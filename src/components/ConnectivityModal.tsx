import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Bluetooth,
  Cast,
  CheckCircle2,
  Headphones,
  RefreshCw,
  ShieldCheck,
  Speaker,
  Volume2,
  Wifi,
  X,
} from 'lucide-react';
import { audioEngine } from '../utils/audioEngine';

interface AudioOutputOption {
  deviceId: string;
  label: string;
  groupId: string;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  isPureStreamMode: boolean;
  onTogglePureStreamMode: (enabled: boolean) => void;
}

export const ConnectivityModal: React.FC<Props> = ({
  isOpen,
  onClose,
  isPureStreamMode,
  onTogglePureStreamMode,
}) => {
  const [outputDevices, setOutputDevices] = useState<AudioOutputOption[]>([]);
  const [selectedSinkId, setSelectedSinkId] = useState<string>(() => audioEngine.getCurrentSinkId() || '');
  const [isScanningOutputs, setIsScanningOutputs] = useState(false);
  const [outputMessage, setOutputMessage] = useState<string | null>(null);
  const [outputError, setOutputError] = useState<string | null>(null);

  const [bluetoothStatus, setBluetoothStatus] = useState<string | null>(null);
  const [bluetoothDeviceName, setBluetoothDeviceName] = useState<string | null>(null);
  const [isPairingBluetooth, setIsPairingBluetooth] = useState(false);

  const [castStatus, setCastStatus] = useState<string | null>(null);
  const [castAvailable, setCastAvailable] = useState<boolean | null>(null);
  const [isCasting, setIsCasting] = useState(false);

  const loadAudioOutputs = useCallback(async (requestLabels = false) => {
    setIsScanningOutputs(true);
    setOutputError(null);

    try {
      if (!navigator.mediaDevices?.enumerateDevices) {
        setOutputError('Este navegador não expõe a seleção avançada de saídas de áudio.');
        setOutputDevices([]);
        return;
      }

      if (requestLabels && navigator.mediaDevices.getUserMedia) {
        try {
          const tempStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          tempStream.getTracks().forEach((track) => track.stop());
        } catch {
          setOutputMessage('Permissão de áudio não concedida — exibindo saídas disponíveis pelo sistema.');
        }
      }

      const devices = await navigator.mediaDevices.enumerateDevices();
      const outputs = devices
        .filter((d) => d.kind === 'audiooutput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          groupId: d.groupId,
          label:
            d.label ||
            (d.deviceId === 'default'
              ? 'Saída Padrão do Sistema'
              : `Dispositivo de Áudio #${idx + 1}`),
        }));

      setOutputDevices(outputs);
      if (outputs.length > 0 && !selectedSinkId) {
        setSelectedSinkId(outputs[0].deviceId);
      }
    } catch (err: any) {
      setOutputError(err?.message || 'Erro ao listar saídas de áudio.');
    } finally {
      setIsScanningOutputs(false);
    }
  }, [selectedSinkId]);

  useEffect(() => {
    if (!isOpen) return;
    loadAudioOutputs(false);

    const audioEl = audioEngine.getAudioElement() as any;
    let cancelWatch: (() => void) | undefined;

    if (audioEl?.remote?.watchAvailability) {
      audioEl.remote
        .watchAvailability((available: boolean) => {
          setCastAvailable(available);
        })
        .then((watchId: number) => {
          cancelWatch = () => {
            audioEl.remote?.cancelWatchAvailability?.(watchId)?.catch?.(() => {});
          };
        })
        .catch(() => {
          setCastAvailable(null);
        });
    }

    return () => {
      cancelWatch?.();
    };
  }, [isOpen, loadAudioOutputs]);

  if (!isOpen) return null;

  const handleSelectOutput = async (device: AudioOutputOption) => {
    audioEngine.playTouchSound('switch');
    setOutputError(null);
    setOutputMessage(null);
    const applied = await audioEngine.setAudioOutputDevice(device.deviceId);
    if (applied) {
      setSelectedSinkId(device.deviceId);
      setOutputMessage(`Áudio roteado para: ${device.label}`);
    } else {
      setOutputError(
        'Seu navegador ou sandbox atual não permite trocar a saída via setSinkId. Selecione a caixa Bluetooth/Wi-Fi diretamente nas saídas de som do aparelho.'
      );
    }
  };

  const handlePairBluetooth = async () => {
    audioEngine.playTouchSound('click');
    setBluetoothStatus(null);
    const navAny = navigator as any;

    if (!navAny.bluetooth || typeof navAny.bluetooth.requestDevice !== 'function') {
      setBluetoothStatus(
        'Web Bluetooth indisponível neste navegador/iFrame. Conecte sua caixa Bluetooth pelo sistema (Android/iOS/Windows) e escolha-a em Saídas de Áudio acima.'
      );
      return;
    }

    setIsPairingBluetooth(true);
    try {
      const device = await navAny.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: ['battery_service', 'device_information'],
      });
      setBluetoothDeviceName(device?.name || 'Dispositivo Bluetooth Pareado');
      setBluetoothStatus(
        `Conectado ao dispositivo "${device?.name || 'Bluetooth'}". Para reproduzir música nele, garanta que o áudio A2DP esteja ativo no sistema.`
      );
      loadAudioOutputs(false);
    } catch (err: any) {
      if (err?.name === 'NotFoundError') {
        setBluetoothStatus('Busca Bluetooth cancelada pelo usuário.');
      } else {
        setBluetoothStatus(
          'Bluetooth bloqueado pela política do navegador ou ambiente embutido. Use o pareamento Bluetooth do sistema e selecione a caixa em Saídas de Áudio.'
        );
      }
    } finally {
      setIsPairingBluetooth(false);
    }
  };

  const handleStartCast = async () => {
    audioEngine.playTouchSound('click');
    setCastStatus(null);
    setIsCasting(true);

    const audioEl = audioEngine.getAudioElement() as any;

    try {
      if (audioEl?.remote && typeof audioEl.remote.prompt === 'function') {
        await audioEl.remote.prompt();
        setCastStatus('Solicitação de transmissão enviada para Google Cast / caixa Wi-Fi.');
        setIsCasting(false);
        return;
      }

      const PresentationReq = (window as any).PresentationRequest;
      if (typeof PresentationReq === 'function') {
        const req = new PresentationReq([window.location.href]);
        const conn = await req.start();
        setCastStatus(`Sessão de transmissão Wi-Fi iniciada (${conn?.state || 'ativa'}).`);
        setIsCasting(false);
        return;
      }

      setCastStatus(
        'Remote Playback / Cast direto não suportado neste ambiente. No Google Chrome ou Edge, clique no menu do navegador (⋮) → "Transmitir, salvar e compartilhar" → "Transmitir..." na mesma rede Wi-Fi.'
      );
    } catch (err: any) {
      if (err?.name === 'NotFoundError') {
        setCastStatus(
          'Nenhuma caixa Google Cast / Wi-Fi encontrada na mesma rede no momento, ou a política de segurança do iFrame bloqueou o diálogo nativo. Use "Transmitir..." no menu do Chrome.'
        );
      } else if (err?.name === 'NotAllowedError') {
        setCastStatus('Transmissão cancelada ou bloqueada pelo navegador.');
      } else {
        setCastStatus(
          'Para enviar o áudio da rádio para Google Cast / Nest / Caixas Wi-Fi, utilize o botão Transmitir do navegador Chrome na mesma rede Wi-Fi.'
        );
      }
    } finally {
      setIsCasting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="connectivity-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm"
    >
      <div className="blue-lcd-casing rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto border-2 border-cyan-400/70 shadow-[0_20px_70px_rgba(0,0,0,0.95),0_0_40px_rgba(0,240,255,0.28)]">
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-cyan-500/35 theme-header-surface flex items-center justify-between gap-3 sticky top-0 z-10 backdrop-blur-md">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-cyan-500/20 border border-cyan-400 flex items-center justify-center shrink-0">
              <Cast className="w-5 h-5 text-cyan-300" />
            </span>
            <div className="min-w-0">
              <h2
                id="connectivity-modal-title"
                className="text-sm sm:text-base font-display font-black text-white uppercase tracking-wide truncate"
              >
                Central de Conectividade & Áudio
              </h2>
              <p className="text-[10px] font-mono-tech text-cyan-300 truncate">
                Google Cast • Caixas Wi-Fi • Bluetooth • Saídas de Áudio
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              audioEngine.playTouchSound('click');
              onClose();
            }}
            aria-label="Fechar central de conectividade"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/25 text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-4 font-mono-tech">
          {/* ANTI-STUTTER / PURE STREAM MODE */}
          <div className="rounded-xl bg-emerald-950/35 border border-emerald-400/50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-black text-emerald-300 uppercase">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Estabilidade de Stream (Anti-Picote)</span>
              </div>
              <p className="font-sans text-xs text-sky-100/90 leading-snug">
                {isPureStreamMode
                  ? 'Modo Stream Direto ativo: filtros pesados desativados para máxima fluidez sem cortes.'
                  : 'Buffer de reprodução estendido com limitador anti-distorção ativo. Ative o Stream Direto se sua internet oscilar.'}
              </p>
            </div>
            <button
              type="button"
              aria-pressed={isPureStreamMode}
              onClick={() => {
                audioEngine.playTouchSound('toggle');
                onTogglePureStreamMode(!isPureStreamMode);
              }}
              className={`min-h-[44px] px-4 rounded-xl border-2 text-[11px] font-black uppercase shrink-0 cursor-pointer transition-all ${
                isPureStreamMode
                  ? 'bg-emerald-400 border-white text-slate-950 shadow-[0_0_16px_rgba(52,211,153,0.7)]'
                  : 'bg-slate-900 border-emerald-400/60 text-emerald-200 hover:border-white'
              }`}
            >
              {isPureStreamMode ? 'STREAM DIRETO ON' : 'ATIVAR STREAM DIRETO'}
            </button>
          </div>

          {/* 1. GOOGLE CAST / CAIXAS WI-FI */}
          <section className="rounded-xl bg-[#000d24]/90 border border-cyan-500/40 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wifi className="w-4 h-4 text-cyan-300" />
                <h3 className="text-xs font-black text-white uppercase">
                  Google Cast & Caixas Wi-Fi
                </h3>
              </div>
              {castAvailable !== null && (
                <span
                  className={`text-[10px] px-2 py-0.5 rounded border ${
                    castAvailable
                      ? 'bg-emerald-950/70 border-emerald-400 text-emerald-200'
                      : 'bg-slate-900 border-white/15 text-slate-300'
                  }`}
                >
                  {castAvailable ? 'Dispositivo Cast detectado' : 'Aguardando rede Wi-Fi'}
                </span>
              )}
            </div>

            <p className="font-sans text-xs text-sky-100/85 leading-relaxed">
              Envie o som da Rádio V8 para Chromecast, Google Nest, Smart TVs ou caixas Wi-Fi compatíveis na mesma rede.
            </p>

            <button
              type="button"
              disabled={isCasting}
              onClick={handleStartCast}
              className="w-full min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 border-2 border-cyan-200 text-white text-xs font-black uppercase flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-60"
            >
              <Cast className="w-4 h-4" />
              <span>{isCasting ? 'BUSCANDO DISPOSITIVOS WI-FI...' : 'CONECTAR GOOGLE CAST / WI-FI'}</span>
            </button>

            {castStatus && (
              <div className="p-2.5 rounded-lg bg-cyan-950/50 border border-cyan-400/40 font-sans text-xs text-cyan-100 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />
                <span>{castStatus}</span>
              </div>
            )}
          </section>

          {/* 2. BLUETOOTH */}
          <section className="rounded-xl bg-[#000d24]/90 border border-indigo-400/40 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bluetooth className="w-4 h-4 text-indigo-300" />
                <h3 className="text-xs font-black text-white uppercase">
                  Conexão Bluetooth
                </h3>
              </div>
              {bluetoothDeviceName && (
                <span className="text-[10px] px-2 py-0.5 rounded bg-indigo-950 border border-indigo-300 text-indigo-200 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  {bluetoothDeviceName}
                </span>
              )}
            </div>

            <p className="font-sans text-xs text-sky-100/85 leading-relaxed">
              Procure dispositivos Bluetooth próximos ou utilize um fone/caixa já pareado no Bluetooth do aparelho.
            </p>

            <button
              type="button"
              disabled={isPairingBluetooth}
              onClick={handlePairBluetooth}
              className="w-full min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 border-2 border-indigo-200 text-white text-xs font-black uppercase flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-60"
            >
              <Bluetooth className="w-4 h-4" />
              <span>{isPairingBluetooth ? 'PROCURANDO BLUETOOTH...' : 'PROCURAR DISPOSITIVO BLUETOOTH'}</span>
            </button>

            {bluetoothStatus && (
              <div className="p-2.5 rounded-lg bg-indigo-950/50 border border-indigo-400/40 font-sans text-xs text-indigo-100 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-indigo-300 shrink-0 mt-0.5" />
                <span>{bluetoothStatus}</span>
              </div>
            )}
          </section>

          {/* 3. SAÍDAS DE ÁUDIO DO SISTEMA */}
          <section className="rounded-xl bg-[#000d24]/90 border border-amber-400/40 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Speaker className="w-4 h-4 text-amber-300" />
                <h3 className="text-xs font-black text-white uppercase">
                  Saídas de Áudio ({outputDevices.length})
                </h3>
              </div>
              <button
                type="button"
                disabled={isScanningOutputs}
                onClick={() => {
                  audioEngine.playTouchSound('click');
                  loadAudioOutputs(true);
                }}
                className="min-h-[36px] px-3 rounded-lg bg-amber-950/80 hover:bg-amber-900 border border-amber-400/70 text-amber-200 text-[10px] font-black uppercase flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isScanningOutputs ? 'animate-spin' : ''}`} />
                <span>DETECTAR CAIXAS / FONES</span>
              </button>
            </div>

            {outputDevices.length === 0 ? (
              <p className="font-sans text-xs text-slate-300 py-1">
                Clique em "Detectar Caixas / Fones" para listar alto-falantes, fones USB, HDMI ou Bluetooth do sistema.
              </p>
            ) : (
              <div className="space-y-1.5">
                {outputDevices.map((dev) => {
                  const active = selectedSinkId === dev.deviceId;
                  return (
                    <button
                      key={dev.deviceId}
                      type="button"
                      onClick={() => handleSelectOutput(dev)}
                      className={`w-full min-h-[44px] px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer transition-all ${
                        active
                          ? 'bg-amber-400/20 border-amber-300 text-white'
                          : 'bg-slate-950/80 border-white/15 text-sky-100 hover:border-amber-300/60'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {dev.label.toLowerCase().includes('bluetooth') ? (
                          <Bluetooth className="w-4 h-4 text-indigo-300 shrink-0" />
                        ) : dev.label.toLowerCase().includes('head') || dev.label.toLowerCase().includes('fone') ? (
                          <Headphones className="w-4 h-4 text-cyan-300 shrink-0" />
                        ) : (
                          <Volume2 className="w-4 h-4 text-amber-300 shrink-0" />
                        )}
                        <span className="text-xs font-bold truncate">{dev.label}</span>
                      </span>
                      {active && (
                        <span className="text-[10px] font-black uppercase text-amber-300 flex items-center gap-1 shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          ATIVA
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {outputMessage && (
              <div className="p-2.5 rounded-lg bg-emerald-950/50 border border-emerald-400/40 font-sans text-xs text-emerald-100 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                <span>{outputMessage}</span>
              </div>
            )}

            {outputError && (
              <div className="p-2.5 rounded-lg bg-rose-950/50 border border-rose-400/40 font-sans text-xs text-rose-100 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
                <span>{outputError}</span>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
