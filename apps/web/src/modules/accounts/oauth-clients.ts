interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleIdentityServices {
  accounts: {
    id: {
      initialize: (options: {
        client_id: string;
        callback: (response: GoogleCredentialResponse) => void;
      }) => void;
      renderButton: (
        parent: HTMLElement,
        options: {
          theme: 'outline';
          size: 'large';
          text: 'continue_with';
          shape: 'rectangular';
          width: number;
          logo_alignment: 'left';
          locale: string;
        },
      ) => void;
    };
  };
}

interface FacebookLoginResponse {
  authResponse?: {
    accessToken?: string;
  };
}

interface FacebookSdk {
  init: (options: { appId: string; xfbml: false; version: 'v23.0' }) => void;
  login: (callback: (response: FacebookLoginResponse) => void, options: { scope: 'email' }) => void;
}

declare global {
  interface Window {
    google?: GoogleIdentityServices;
    FB?: FacebookSdk;
  }
}

const scriptLoads = new Map<string, Promise<void>>();
let initializedFacebookAppId: string | null = null;

function loadScript(id: string, src: string): Promise<void> {
  const existingLoad = scriptLoads.get(id);
  if (existingLoad) return existingLoad;

  const existingScript = document.getElementById(id) as HTMLScriptElement | null;
  if (existingScript?.dataset.loaded === 'true') return Promise.resolve();

  const script = existingScript ?? document.createElement('script');
  script.id = id;
  script.async = true;
  script.src = src;

  const load = new Promise<void>((resolve, reject) => {
    script.addEventListener(
      'load',
      () => {
        script.dataset.loaded = 'true';
        resolve();
      },
      { once: true },
    );
    script.addEventListener(
      'error',
      () => {
        script.remove();
        scriptLoads.delete(id);
        reject(new Error(`Unable to load OAuth provider SDK: ${id}`));
      },
      { once: true },
    );
    if (!existingScript) document.head.appendChild(script);
  });

  scriptLoads.set(id, load);
  return load;
}

export async function loadGoogleIdentityServices(): Promise<GoogleIdentityServices> {
  if (!window.google) {
    await loadScript('google-identity-services', 'https://accounts.google.com/gsi/client');
  }
  if (!window.google?.accounts?.id) {
    throw new Error('Google Identity Services is unavailable.');
  }
  return window.google;
}

export async function initializeFacebookSdk(appId: string): Promise<FacebookSdk> {
  if (!window.FB) {
    await loadScript('facebook-jssdk', 'https://connect.facebook.net/en_US/sdk.js');
  }
  if (!window.FB) throw new Error('Facebook SDK is unavailable.');
  if (initializedFacebookAppId !== appId) {
    window.FB.init({ appId, xfbml: false, version: 'v23.0' });
    initializedFacebookAppId = appId;
  }
  return window.FB;
}
