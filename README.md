# CyberAcademy | Frontend web

Interfaz web de CyberAcademy, una plataforma educativa para aprender ciberseguridad mediante teoría, preguntas de comprensión y prácticas calificadas.

**[Abrir la web](https://migueltalavera.site/) · [Guía para el profesor](#guía-para-el-profesor) · [Repositorio del backend](https://github.com/CyberAcademyU/cyberacademy-backend) · [Código de la web publicada](https://github.com/CyberAcademyU/cyberacademy-frontend/tree/develop)**

Este repositorio contiene las pantallas y la navegación. Angular presenta el contenido y recoge las respuestas; el backend Spring Boot decide los permisos, califica las prácticas y guarda el progreso. Esta guía describe la **web publicada**, que se despliega desde `develop`. GitHub abre `master` por defecto; usa `develop` para seguir el código de la versión publicada.

## Guía para el profesor

### 1. Visitar la web sin cuenta

1. Abre [CyberAcademy](https://migueltalavera.site/) y selecciona **Explorar módulos**. También puedes abrir directamente el [catálogo público](https://migueltalavera.site/explorar).
2. Revisa los títulos y descripciones de los módulos publicados. Para cursarlos, necesitas una cuenta de estudiante.

### 2. Hacer el recorrido como estudiante

1. En la portada, pulsa **Crear cuenta**. Para registrarte por correo, escribe tu nombre, apellido y correo, confirma que la dirección esté bien escrita y pulsa **Sí, enviar código**. En la siguiente pantalla, introduce el **código de 6 dígitos** que llega al correo y elige y repite tu contraseña antes de activar la cuenta. Tienes **15 minutos desde el registro**; si no verificas a tiempo, vuelve a registrarte. Si no ves el correo, revisa spam, comprueba la dirección y usa la opción de reenvío antes de que venza el plazo. Si ya tienes cuenta, usa **Iniciar sesión** o la recuperación de contraseña.
2. También puedes entrar con **Google** y completar el perfil si la aplicación te lo solicita.
3. En **Aprender**, abre un módulo activo. Lee la primera teoría y pulsa **Comprobar respuesta**. Una respuesta correcta habilita el siguiente paso. Tras las **tres teorías** se habilita la **práctica**.
4. Revisa tus respuestas antes de confirmar. La práctica es de **un solo intento**: el servidor calcula y guarda la nota, y no puedes cambiar las respuestas después de enviarlas. Abre **Mis resultados** para consultar el avance y la nota de cada módulo.
5. Desde la barra del panel puedes ir a **Mi perfil**, **Clasificación** y **Mensajes**. En el perfil puedes actualizar tu foto y revisar la vinculación con Google. **Mensajes** es la bandeja interna para avisos de administración. **Rocu**, el asistente virtual, solo aparece dentro del panel, tras completar el acceso y las verificaciones que correspondan.

### 3. Ver el panel de administración en una demostración

No hay un rol separado de profesor. El registro público da acceso **como estudiante**. Para ver el panel de administración, coordina una demostración con quien administra CyberAcademy, idealmente en un entorno de prueba con datos ficticios. No hace falta compartir contraseñas ni usar datos reales de estudiantes.

| Sección | Qué se puede mostrar |
| --- | --- |
| **Resumen** | Indicadores, avance por módulo y actividad reciente. |
| **Módulos** | Creación de módulos, orden en el catálogo, nota mínima y **Editar contenido** para preparar las teorías y las preguntas de la práctica. |
| **Estudiantes** | Avance, notas por módulo y detalle de cada estudiante. La nota se obtiene de la práctica; no se registra a mano. |
| **Enviar mensaje** | Redacción y confirmación de un aviso para todos los estudiantes activos y verificados o para una selección. Se recibe dentro de la web; no se envía por correo ni como notificación móvil. Para mostrar la vista previa con el texto y el número de destinatarios, usa **Revisar envío** y no pulses **Confirmar y enviar**. |
| **Mi perfil → Cuenta y seguridad → Segundo factor** | Estado del autenticador. El acceso de administrador pide MFA después de la contraseña o del inicio con Google. Se usa el código de la app autenticadora, distinto al código de registro que llega al correo. |

### Imágenes y video en una teoría

En **Módulos → Editar contenido**, abre una teoría y busca **Recursos de la teoría**. Puedes añadir hasta dos imágenes y un video mediante enlaces HTTPS. Pulsa **Guardar sesión**; los recursos quedan debajo del texto y antes de la pregunta de comprensión. Para retirarlos, borra sus enlaces y guarda otra vez.

Usa imágenes con URL directa al archivo y contenido cuya publicación esté autorizada. Los videos de YouTube compatibles y archivos directos `.mp4` o `.webm` pueden reproducirse en la página; otros enlaces HTTPS se abren aparte. Comprueba la visualización con un estudiante de prueba: depende de la disponibilidad y los permisos del sitio de origen.

## Qué contiene el código

El frontend usa Angular 22 con componentes standalone y signals, TypeScript 6 y RxJS 7.8. Las pruebas unitarias usan Vitest.

| Área en `develop` | Responsabilidad |
| --- | --- |
| [`src/app/app.routes.ts`](https://github.com/CyberAcademyU/cyberacademy-frontend/blob/develop/src/app/app.routes.ts) | Portada, catálogo, autenticación y rutas protegidas por sesión o rol. |
| [`src/app/core/`](https://github.com/CyberAcademyU/cyberacademy-frontend/tree/develop/src/app/core) | Comunicación con la API REST, tipos de datos, interceptores y guardas de rutas. |
| [`src/app/features/`](https://github.com/CyberAcademyU/cyberacademy-frontend/tree/develop/src/app/features) | Pantallas de autenticación, aprendizaje, administración, perfil, clasificación y mensajes. |
| [`src/app/shared/`](https://github.com/CyberAcademyU/cyberacademy-frontend/tree/develop/src/app/shared) | Componentes y utilidades que se reutilizan en distintas pantallas. |
| [`src/environments/`](https://github.com/CyberAcademyU/cyberacademy-frontend/tree/develop/src/environments) | Ajustes públicos del frontend: URL de la API y origen de almacenamiento de fotos. |

La API intercambia datos con el frontend bajo `/api/v1`. El navegador usa cookies de sesión `HttpOnly`; Angular no guarda los tokens en JavaScript. Las guardas ayudan a dirigir al usuario a la pantalla correcta, pero el backend es el que hace cumplir los permisos y la verificación de administrador. Consulta la [documentación de seguridad del backend](https://github.com/CyberAcademyU/cyberacademy-backend/blob/develop/SEGURIDAD.md) para más detalle.

## Ejecutar y probar de forma local

Usa Node.js 22.23.2, la versión configurada para el despliegue del frontend, y npm. La versión de npm declarada por el proyecto está en [`package.json`](https://github.com/CyberAcademyU/cyberacademy-frontend/blob/develop/package.json).

```bash
git clone --branch develop https://github.com/CyberAcademyU/cyberacademy-frontend.git
cd cyberacademy-frontend
npm ci
npm start
```

Abre `http://localhost:4200`. La configuración de desarrollo del repositorio apunta a la API publicada. **Antes de probar registro, notas o mensajes**, inicia el [backend en un entorno local de prueba](https://github.com/CyberAcademyU/cyberacademy-backend) y cambia `apiUrl` en `src/environments/environment.development.ts` a `http://localhost:8080/api/v1` en tu copia; el backend debe permitir el origen exacto del frontend. El inicio con Google, el correo y la subida de fotos requieren que sus servicios estén configurados para ese entorno. No copies secretos de producción ni los pongas en `src/environments/`: esos archivos se compilan y se distribuyen al navegador.

| Comando | Resultado |
| --- | --- |
| `npm start` | Inicia el servidor de desarrollo y usa `environment.development.ts`. |
| `npm test -- --watch=false` | Ejecuta una vez las pruebas unitarias. |
| `npm run build` | Compila para producción con `environment.ts`; la salida web está en `dist/frontend/browser`. |
| `npm run watch` | Recompila en modo desarrollo al modificar archivos. |

### Publicación y contribución

Render aloja el frontend como sitio estático y el backend por separado. El frontend se compila desde `develop` con `npm ci && npm run build`. Las rutas de Angular necesitan la reescritura `/* → /index.html` para abrirse directamente o recargarse. Cualquier nuevo origen debe autorizarse explícitamente en el backend; nunca guardes tokens, contraseñas ni archivos `.env` en Git.

Para cambios de código, crea una rama desde `develop`, abre un Pull Request y espera revisión y pruebas antes de fusionar. El alcance de la documentación y la evaluación es **web**; no se necesita Android Studio ni instalar un APK.
