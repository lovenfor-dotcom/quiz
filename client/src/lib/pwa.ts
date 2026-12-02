export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<{ outcome?: 'accepted' | 'dismissed' } | void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type Listener = () => void;

class PwaInstallManager {
  private deferredPrompt: BeforeInstallPromptEvent | null = null;
  private listeners = new Set<Listener>();
  public installing = false;
  public installed = false;
  public feedbackMessage: string | null = null;

  constructor() {
    if (typeof window === 'undefined') return;

    this.installed =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.deferredPrompt = e as BeforeInstallPromptEvent;
      this.feedbackMessage = null;
      this.emit();
    });

    window.addEventListener('appinstalled', () => {
      this.deferredPrompt = null;
      this.installing = false;
      this.installed = true;
      this.feedbackMessage = 'QuizNeo 앱 설치가 완료되었습니다!';
      this.emit();
    });
  }

  public canInstall(): boolean {
    return !this.installed && this.deferredPrompt !== null;
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    this.listeners.forEach((l) => l());
  }

  public async triggerInstall(): Promise<void> {
    const promptEvent = this.deferredPrompt;
    if (!promptEvent || this.installing) return;

    this.installing = true;
    this.feedbackMessage = null;
    this.emit();

    // Clear deferredPrompt immediately since Chromium allows calling prompt() only once
    this.deferredPrompt = null;

    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === 'accepted') {
        this.feedbackMessage =
          '앱을 설치하고 있습니다. 잠시 후 홈 화면(또는 앱 목록)에 QuizNeo가 추가됩니다.';
      } else {
        this.installing = false;
      }
    } catch {
      this.installing = false;
      this.feedbackMessage =
        '자동 설치 창을 열지 못했습니다. 브라우저 우측 상단 메뉴(⋮)에서 "앱 설치"를 눌러주세요.';
    } finally {
      this.emit();
    }
  }
}

export const pwaManager = new PwaInstallManager();
