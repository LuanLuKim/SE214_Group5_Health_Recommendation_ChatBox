import {
  ApiError,
  getAccountSession,
  oauthSignIn,
  type AccountSession,
  type OAuthSignInRequest,
} from '../../lib/api';

type ProviderResult = { kind: 'consent' } | { kind: 'authenticated'; session: AccountSession };

export async function authenticateProvider(request: OAuthSignInRequest): Promise<ProviderResult> {
  try {
    await oauthSignIn(request);
  } catch (error) {
    if (!request.consent && error instanceof ApiError && error.code === 'CONSENT_REQUIRED') {
      return { kind: 'consent' };
    }
    throw error;
  }
  const { data } = await getAccountSession();
  return { kind: 'authenticated', session: data };
}

export function providerError(error: unknown): string {
  if (error instanceof ApiError && error.code === 'EMAIL_ALREADY_REGISTERED') {
    return 'Email này đã có tài khoản. Hãy đăng nhập bằng email và mật khẩu đã đăng ký.';
  }
  return error instanceof ApiError ? error.message : 'Không thể đăng nhập. Vui lòng thử lại.';
}
