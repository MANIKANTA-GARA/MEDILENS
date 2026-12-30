import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSpeechSynthesis } from '../hooks/useSpeechSynthesis';
import * as supabaseModule from '../services/supabaseClient';
import { AccessibilitySettings } from '../components/accessibility/AccessibilitySettings';
import { LabResultsTable } from '../components/analysis/LabResultsTable';
import { MedicineInformationCard } from '../components/analysis/MedicineInformationCard';
import { SaveHistoryModal } from '../components/analysis/SaveHistoryModal';
import { UrgentNoticeBanner } from '../components/analysis/UrgentNoticeBanner';
import { ConsentCheckbox } from '../components/upload/ConsentCheckbox';
import { LoginForm } from '../components/auth/LoginForm';
import { RegisterForm } from '../components/auth/RegisterForm';
import { PlaybackControls } from '../components/voice/PlaybackControls';
import { VoicePlayer } from '../components/voice/VoicePlayer';
import { AccessibilityProvider } from '../contexts/AccessibilityContext';
import { AuthProvider } from '../contexts/AuthContext';
import { LandingPage } from '../pages/LandingPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { ResetPasswordPage } from '../pages/ResetPasswordPage';

function withProviders(ui: React.ReactNode) {
  const client = new QueryClient();
  return (
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AuthProvider>
          <AccessibilityProvider>{ui}</AccessibilityProvider>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('MediLens Frontend UI', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });
  it('renders LandingPage hero, redesigned sections, tagline reveal, and safety links', () => {
    render(withProviders(<LandingPage />));

    expect(
      screen.getByText(/Your Medical Reports, Understood in Your Language\./i)
    ).toBeInTheDocument();
    expect(screen.getByText(/How MediLens works/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Complete Blood Count/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Understand Your Health\./i)).toBeInTheDocument();
    expect(screen.getAllByText(/In Your Language\./i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Understand your next report with confidence/i)).toBeInTheDocument();
    expect(screen.getByText(/Temporary upload processing/i)).toBeInTheDocument();
    expect(screen.getByText(/Strict row level isolation/i)).toBeInTheDocument();
    expect(screen.getByText(/Consent before saving history/i)).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Get Started/i }).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: /Learn More/i })).toHaveAttribute('href', '#how-it-works');
    expect(screen.getAllByText(/Core Product Promise/i).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: /Privacy policy/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Medical safety disclaimer/i })).toBeInTheDocument();
  });

  it('validates LoginForm email and password fields client side', async () => {
    render(withProviders(<LoginForm onForgotPassword={() => {}} />));

    fireEvent.click(screen.getByRole('button', { name: /Sign in/i }));

    await waitFor(() => {
      expect(screen.getByText(/Enter a valid email address/i)).toBeInTheDocument();
    });
  });

  it('validates RegisterForm password match and terms acceptance', async () => {
    render(withProviders(<RegisterForm />));

    fireEvent.change(screen.getByLabelText(/Full name/i), { target: { value: 'Aarav Nair' } });
    fireEvent.change(screen.getByLabelText(/Email address/i), { target: { value: 'aarav@example.com' } });
    fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: 'StrongPass123' } });
    fireEvent.change(screen.getByLabelText(/Confirm password/i), { target: { value: 'Different123' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Create account/i }));

    await waitFor(() => {
      expect(screen.getByText(/Passwords do not match/i)).toBeInTheDocument();
    });
  });

  it('toggles Large text and High contrast accessibility classes on root HTML', () => {
    render(withProviders(<AccessibilitySettings />));

    const switches = screen.getAllByRole('switch');
    expect(switches.length).toBe(3);

    fireEvent.click(switches[0]!);
    expect(document.documentElement.classList.contains('large-text')).toBe(true);

    fireEvent.click(switches[1]!);
    expect(document.documentElement.classList.contains('high-contrast')).toBe(true);
  });

  it('renders LabResultsTable with printed ranges, missing range notice, and status indicators', () => {
    render(
      <LabResultsTable
        results={[
          {
            test_name: 'Hemoglobin',
            measured_value: 10.5,
            unit: 'g/dL',
            reference_range: '12-16 g/dL',
            lower_reference_value: 12,
            upper_reference_value: 16,
            status: 'LOW',
            explanation: 'Below printed range.',
            confidence: 0.98,
          },
          {
            test_name: 'Vitamin D',
            measured_value: 18.4,
            unit: 'ng/mL',
            reference_range: null,
            lower_reference_value: null,
            upper_reference_value: null,
            status: 'UNKNOWN',
            explanation: 'Reference range missing.',
            confidence: 0.95,
          },
        ]}
        translatedMap={new Map()}
        onReplayItem={() => {}}
      />
    );

    expect(screen.getAllByText('Hemoglobin').length).toBeGreaterThan(0);
    expect(screen.getAllByText('LOW').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Reference range not provided').length).toBeGreaterThan(0);
    expect(screen.getAllByText('UNKNOWN').length).toBeGreaterThan(0);
  });

  it('displays calm text fallback message in VoicePlayer when browser voice pack is unavailable', () => {
    render(
      <VoicePlayer
        language="te"
        onLanguageChange={() => {}}
        fullText="మీ హిమోగ్లోబిన్ విలువ 10.5 g/dL."
        speech={{
          isSupported: true,
          status: 'idle',
          rate: 0.95,
          setRate: () => {},
          activeSectionLabel: null,
          hasExactLanguageVoice: false,
          matchedVoiceName: null,
          errorMessage:
            'No local Telugu voice pack was detected on this device. The complete Telugu text remains available below.',
          speak: () => {},
          pause: () => {},
          resume: () => {},
          stop: () => {},
        }}
      />
    );

    expect(screen.getByText(/No local Telugu voice pack was detected/i)).toBeInTheDocument();
  });

  it('renders custom 404 NotFoundPage with navigation links back home', () => {
    render(withProviders(<NotFoundPage />));
    expect(screen.getByText(/Error 404/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Back to home/i })).toBeInTheDocument();
  });

  it('switches hero and standalone lab previews across supported languages including localized status label', () => {
    render(withProviders(<LandingPage />));

    fireEvent.click(screen.getByRole('button', { name: 'Telugu' }));
    expect(screen.getByText('తక్కువ')).toBeInTheDocument();
    expect(screen.getByText(/మీ హిమోగ్లోబిన్ విలువ/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Tamil' }));
    expect(screen.getByText('குறைவு')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Telugu sample preview' }));
    expect(screen.getByText('తక్కువ')).toBeInTheDocument();
  });

  it('renders UrgentNoticeBanner only when verbatim urgent wording exists', () => {
    const { container } = render(<UrgentNoticeBanner urgentNotice={null} />);
    expect(container).toBeEmptyDOMElement();

    render(<UrgentNoticeBanner urgentNotice="CRITICAL VALUE - physician notified." />);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText(/CRITICAL VALUE - physician notified\./)).toBeInTheDocument();
  });

  it('renders MedicineInformationCard with reference badge, expired alert, and verbatim Rx instructions', () => {
    render(
      <MedicineInformationCard
        medicine={{
          medicine_name: 'DEMOCET 500',
          generic_name: 'Paracetamol',
          active_ingredient: 'Paracetamol',
          strength: '500 mg',
          dosage_form: 'Tablet',
          manufacturer: 'Demo Pharma',
          expiry_date: '2020-01-31',
          expiry_text: 'EXP: 01/2020',
          general_uses: 'Used for fever and mild pain.',
          common_side_effects: ['Rare nausea'],
          warnings: ['Confirm with a pharmacist.'],
          storage_info: 'Store below 30 C.',
          prescription_instructions: '1 tablet twice daily after food for 3 days',
          identification_confidence: 0.95,
          verification_status: 'REFERENCE_MATCHED',
          reference_source: 'openFDA drug labels (US)',
          needs_manual_review: false,
        }}
      />
    );

    expect(screen.getByText('REFERENCE MATCHED')).toBeInTheDocument();
    expect(screen.getByText(/openFDA drug labels/i)).toBeInTheDocument();
    expect(screen.getByText(/printed expiry date appears to have passed/i)).toBeInTheDocument();
    expect(screen.getByText('1 tablet twice daily after food for 3 days')).toBeInTheDocument();
  });

  it('requires explicit consent inside SaveHistoryModal before enabling save button', () => {
    const onSave = vi.fn();
    render(
      <SaveHistoryModal open saving={false} onClose={() => {}} onConfirmSave={onSave} />
    );

    const saveBtn = screen.getByRole('button', { name: /Save to history/i });
    expect(saveBtn).toBeDisabled();

    fireEvent.click(screen.getByRole('checkbox'));
    expect(saveBtn).not.toBeDisabled();

    fireEvent.click(saveBtn);
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('shows expired-link fallback on ResetPasswordPage when no recovery session is active', async () => {
    render(withProviders(<ResetPasswordPage />));
    expect(await screen.findByText(/Set a new password/i)).toBeInTheDocument();
    expect(screen.getByText(/reset link is missing or expired/i)).toBeInTheDocument();
  });

  it('informs user about temporary mode inside ConsentCheckbox when DB history tables are missing', () => {
    render(
      withProviders(
        <ConsentCheckbox
          aiConsent={true}
          onAiConsentChange={() => {}}
          saveHistory={false}
          onSaveHistoryChange={() => {}}
          historyAvailable={false}
        />
      )
    );
    expect(screen.getByText(/Temporary 60-minute analysis still works right now/i)).toBeInTheDocument();
    const checkboxes = screen.getAllByRole('checkbox');
    expect(checkboxes[1]).toBeDisabled();
  });

  it('renders ElevenLabs Voice badge, voice selector, and loading/pause/resume/stop playback controls', () => {
    render(
      <VoicePlayer
        language="te"
        onLanguageChange={() => {}}
        fullText="మీ హిమోగ్లోబిన్ విలువ 10.5 g/dL."
        speech={{
          isSupported: true,
          provider: 'elevenlabs',
          status: 'loading',
          rate: 0.95,
          setRate: () => {},
          activeSectionLabel: 'Full Explanation',
          hasExactLanguageVoice: true,
          matchedVoiceName: 'George (Default)',
          voices: [
            { voice_id: 'JBFqnCBsd6RMkjVDRZzb', name: 'George (Default)', source: 'configured' },
            { voice_id: 'EXAVITQu4vr4xnSDxMaL', name: 'Sarah', source: 'elevenlabs_account' },
          ],
          selectedVoiceId: 'JBFqnCBsd6RMkjVDRZzb',
          setSelectedVoiceId: () => {},
          errorMessage: null,
          speak: () => {},
          pause: () => {},
          resume: () => {},
          stop: () => {},
        }}
      />
    );

    expect(screen.getByText('ElevenLabs Voice')).toBeInTheDocument();
    expect(screen.getByText(/Generating voice audio/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cancel/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Voice speaker/i)).toBeInTheDocument();

    const { rerender } = render(
      <PlaybackControls
        status="playing"
        rate={0.95}
        onPlay={() => {}}
        onPause={() => {}}
        onResume={() => {}}
        onStop={() => {}}
        onRateChange={() => {}}
      />
    );
    expect(screen.getByRole('button', { name: /Pause/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Stop/i })).toBeInTheDocument();

    rerender(
      <PlaybackControls
        status="paused"
        rate={0.95}
        onPlay={() => {}}
        onPause={() => {}}
        onResume={() => {}}
        onStop={() => {}}
        onRateChange={() => {}}
      />
    );
    expect(screen.getByRole('button', { name: /Resume/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Stop/i })).toBeInTheDocument();
  });

  it('uses ElevenLabs TTS with cache deduplication and falls back to Web Speech when unavailable', async () => {
    const speakMock = vi.fn();
    const cancelMock = vi.fn();
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        getVoices: () => [{ name: 'Telugu IN', lang: 'te-IN' }],
        addEventListener: () => {},
        removeEventListener: () => {},
        speak: speakMock,
        cancel: cancelMock,
      },
    });
    // Minimal SpeechSynthesisUtterance stub in jsdom
    (globalThis as unknown as { SpeechSynthesisUtterance: unknown }).SpeechSynthesisUtterance = class {
      text: string;
      lang = '';
      rate = 1;
      onend: (() => void) | null = null;
      onerror: ((e: { error: string }) => void) | null = null;
      constructor(t: string) {
        this.text = t;
      }
    };

    const audioPlaySpy = vi.fn(async () => undefined);
    (globalThis as unknown as { Audio: unknown }).Audio = class {
      src = '';
      playbackRate = 1;
      currentTime = 0;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      pause = vi.fn();
      play = audioPlaySpy;
    };
    URL.createObjectURL = vi.fn(() => 'blob:mock-elevenlabs-audio');
    URL.revokeObjectURL = vi.fn();

    const getSessionSpy = vi
      .spyOn(supabaseModule.supabase!.auth, 'getSession')
      .mockResolvedValue({ data: { session: { access_token: 'jwt-test' } as never }, error: null });

    let ttsCalls = 0;
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const u = String(url);
      if (u.endsWith('/tts/status')) {
        return new Response(
          JSON.stringify({
            provider: 'elevenlabs',
            configured: true,
            modelId: 'eleven_v3',
            defaultVoiceId: 'JBFqnCBsd6RMkjVDRZzb',
            outputFormat: 'mp3_44100_128',
            supportedLanguages: ['en', 'hi', 'te'],
            voices: [{ voice_id: 'JBFqnCBsd6RMkjVDRZzb', name: 'George (Default)', source: 'configured' }],
            catalogAvailable: false,
            voiceMap: {},
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      ttsCalls += 1;
      if (ttsCalls === 1) {
        return new Response(new Uint8Array([1, 2, 3]), {
          status: 200,
          headers: { 'Content-Type': 'audio/mpeg', 'X-TTS-Provider': 'elevenlabs' },
        });
      }
      return new Response(
        JSON.stringify({
          error: {
            code: 'TTS_PERMISSION_ERROR',
            message: 'ElevenLabs API key missing permission. Using browser speech fallback.',
          },
        }),
        { status: 503, headers: { 'Content-Type': 'application/json' } }
      );
    });

    function HookHarness() {
      const tts = useSpeechSynthesis('te');
      return (
        <div>
          <span data-testid="provider">{tts.provider}</span>
          <span data-testid="err">{tts.errorMessage || ''}</span>
          <button type="button" onClick={() => tts.speak('మీ హిమోగ్లోబిన్ సాధారణం.', 'Summary')}>
            Speak Same
          </button>
          <button type="button" onClick={() => tts.speak('కొత్త వాక్యం.', 'Item')}>
            Speak Fallback
          </button>
        </div>
      );
    }

    render(withProviders(<HookHarness />));
    await waitFor(() => expect(screen.getByTestId('provider')).toHaveTextContent('elevenlabs'));

    // First play -> calls /tts/speak once
    fireEvent.click(screen.getByRole('button', { name: 'Speak Same' }));
    await waitFor(() => expect(audioPlaySpy).toHaveBeenCalledTimes(1));
    expect(ttsCalls).toBe(1);

    // Repeat same text -> served from client Blob cache with ZERO extra /tts/speak fetches
    fireEvent.click(screen.getByRole('button', { name: 'Speak Same' }));
    await waitFor(() => expect(audioPlaySpy).toHaveBeenCalledTimes(2));
    expect(ttsCalls).toBe(1);

    // Different text returns 503 -> falls back cleanly to browser Web Speech API
    fireEvent.click(screen.getByRole('button', { name: 'Speak Fallback' }));
    await waitFor(() => expect(speakMock).toHaveBeenCalled());
    expect(screen.getByTestId('provider')).toHaveTextContent('web_speech');
    expect(screen.getByTestId('err')).toHaveTextContent(/browser speech fallback/i);

    getSessionSpy.mockRestore();
    fetchMock.mockRestore();
  });
});
