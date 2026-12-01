package com.cyberacademy.app;

import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyPermanentlyInvalidatedException;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import androidx.annotation.NonNull;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.FragmentActivity;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.Signature;
import java.security.spec.ECGenParameterSpec;

/**
 * Acceso con huella: llave EC P-256 en el chip de seguridad del teléfono (Android Keystore).
 *
 * La llave privada nunca sale del Keystore y solo puede firmar después de una verificación
 * biométrica fuerte (BiometricPrompt + CryptoObject). Si el usuario registra una huella nueva en
 * el teléfono, Android invalida la llave y hay que volver a activar el acceso.
 */
@CapacitorPlugin(name = "DeviceKey")
public class DeviceKeyPlugin extends Plugin {
    private static final String KEYSTORE = "AndroidKeyStore";
    private static final int AUTHENTICATORS = BiometricManager.Authenticators.BIOMETRIC_STRONG;

    @PluginMethod
    public void isAvailable(PluginCall call) {
        int status = BiometricManager.from(getContext()).canAuthenticate(AUTHENTICATORS);
        JSObject result = new JSObject();
        result.put("available", status == BiometricManager.BIOMETRIC_SUCCESS);
        result.put("reason", reason(status));
        call.resolve(result);
    }

    @PluginMethod
    public void createKey(PluginCall call) {
        String alias = alias(call);
        if (alias == null) return;
        try {
            KeyGenParameterSpec.Builder spec = new KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_SIGN)
                    .setAlgorithmParameterSpec(new ECGenParameterSpec("secp256r1"))
                    .setDigests(KeyProperties.DIGEST_SHA256)
                    .setUserAuthenticationRequired(true)
                    .setInvalidatedByBiometricEnrollment(true);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                // 0 s: cada firma exige su propia verificación biométrica.
                spec.setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG);
            }
            KeyPairGenerator generator = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, KEYSTORE);
            generator.initialize(spec.build());
            KeyPair pair = generator.generateKeyPair();
            JSObject result = new JSObject();
            result.put("publicKey", Base64.encodeToString(pair.getPublic().getEncoded(), Base64.NO_WRAP));
            call.resolve(result);
        } catch (Exception e) {
            call.reject("No se pudo crear la llave del dispositivo.", "KEY_ERROR", e);
        }
    }

    @PluginMethod
    public void sign(PluginCall call) {
        String alias = alias(call);
        String challenge = call.getString("challenge");
        if (alias == null) return;
        if (challenge == null || challenge.isEmpty() || challenge.length() > 100) {
            call.reject("Reto no válido.", "BAD_INPUT");
            return;
        }
        Signature signature;
        try {
            KeyStore keyStore = KeyStore.getInstance(KEYSTORE);
            keyStore.load(null);
            PrivateKey key = (PrivateKey) keyStore.getKey(alias, null);
            if (key == null) {
                call.reject("Este dispositivo no tiene la huella activada.", "KEY_MISSING");
                return;
            }
            signature = Signature.getInstance("SHA256withECDSA");
            signature.initSign(key);
        } catch (KeyPermanentlyInvalidatedException e) {
            deleteQuietly(alias);
            call.reject("Las huellas del teléfono cambiaron. Vuelve a activar el acceso con huella.", "KEY_INVALIDATED");
            return;
        } catch (Exception e) {
            call.reject("No se pudo usar la llave del dispositivo.", "SIGN_ERROR", e);
            return;
        }

        String title = call.getString("title", "Entrar con huella");
        String subtitle = call.getString("subtitle", "");
        String cancel = call.getString("cancel", "Cancelar");
        Signature signer = signature;
        getActivity().runOnUiThread(() -> {
            BiometricPrompt prompt = new BiometricPrompt((FragmentActivity) getActivity(),
                    ContextCompat.getMainExecutor(getContext()), new BiometricPrompt.AuthenticationCallback() {
                @Override
                public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                    try {
                        BiometricPrompt.CryptoObject crypto = result.getCryptoObject();
                        Signature unlocked = crypto != null && crypto.getSignature() != null ? crypto.getSignature() : signer;
                        unlocked.update(challenge.getBytes(StandardCharsets.US_ASCII));
                        JSObject out = new JSObject();
                        out.put("signature", Base64.encodeToString(unlocked.sign(), Base64.NO_WRAP));
                        call.resolve(out);
                    } catch (Exception e) {
                        call.reject("No se pudo firmar con la huella.", "SIGN_ERROR", e);
                    }
                }

                @Override
                public void onAuthenticationError(int code, @NonNull CharSequence message) {
                    boolean cancelled = code == BiometricPrompt.ERROR_USER_CANCELED
                            || code == BiometricPrompt.ERROR_NEGATIVE_BUTTON
                            || code == BiometricPrompt.ERROR_CANCELED;
                    call.reject(message.toString(), cancelled ? "CANCELLED" : "AUTH_ERROR");
                }
                // onAuthenticationFailed (dedo no reconocido): el diálogo sigue abierto para reintentar.
            });
            BiometricPrompt.PromptInfo info = new BiometricPrompt.PromptInfo.Builder()
                    .setTitle(title)
                    .setSubtitle(subtitle)
                    .setNegativeButtonText(cancel)
                    .setAllowedAuthenticators(AUTHENTICATORS)
                    .setConfirmationRequired(false)
                    .build();
            prompt.authenticate(info, new BiometricPrompt.CryptoObject(signer));
        });
    }

    @PluginMethod
    public void deleteKey(PluginCall call) {
        String alias = alias(call);
        if (alias == null) return;
        deleteQuietly(alias);
        call.resolve();
    }

    private String alias(PluginCall call) {
        String alias = call.getString("alias");
        if (alias == null || !alias.matches("[A-Za-z0-9_.-]{1,64}")) {
            call.reject("Alias no válido.", "BAD_INPUT");
            return null;
        }
        return alias;
    }

    private void deleteQuietly(String alias) {
        try {
            KeyStore keyStore = KeyStore.getInstance(KEYSTORE);
            keyStore.load(null);
            if (keyStore.containsAlias(alias)) keyStore.deleteEntry(alias);
        } catch (Exception ignored) {
            // Si no se puede borrar, la credencial ya se revocó en el servidor.
        }
    }

    private static String reason(int status) {
        switch (status) {
            case BiometricManager.BIOMETRIC_SUCCESS: return "OK";
            case BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED: return "NONE_ENROLLED";
            case BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE: return "NO_HARDWARE";
            case BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE: return "HW_UNAVAILABLE";
            case BiometricManager.BIOMETRIC_ERROR_SECURITY_UPDATE_REQUIRED: return "SECURITY_UPDATE_REQUIRED";
            default: return "UNAVAILABLE";
        }
    }
}
