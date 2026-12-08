import { describe, expect, it } from 'vitest';
import { verifiedUploadUrl } from './profile-photo-upload';
import { environment } from '../../../environments/environment';

describe('profile photo upload link', () => {
  const version = 'a987fbc9-4bed-4078-8f07-9141ba07c9f3';
  const path = '/storage/v1/object/upload/sign/cyberacademy-profile-photos/staging/' + version + '.jpg';
  const uploadUrl = environment.profileStorageOrigin + path + '?token=example';

  it('accepts the expected Storage origin and exact version path', () => {
    expect(verifiedUploadUrl({ version, uploadUrl })).toBe(uploadUrl);
  });

  it('rejects links outside the configured origin or upload path', () => {
    expect(() => verifiedUploadUrl({ version, uploadUrl: 'https://example.com' + path + '?token=example' })).toThrow();
    expect(() => verifiedUploadUrl({ version, uploadUrl: uploadUrl.replace('/staging/', '/photos/') })).toThrow();
    expect(() => verifiedUploadUrl({ version, uploadUrl: uploadUrl.replace('?token=example', '') })).toThrow();
  });
});
