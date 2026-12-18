import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Camera, Check, CheckCircle2, FileText, Loader2, Upload, UserCheck, X } from 'lucide-react';
import { api } from '../api/client';
import type { AccessZoneItem, RfidCardItem } from '../types';

interface AddVisitorModalProps {
  open: boolean;
  zones: AccessZoneItem[];
  rfidCards: RfidCardItem[];
  onClose: () => void;
  onSuccess: (visitorId: string) => void;
}

export const AddVisitorModal: React.FC<AddVisitorModalProps> = ({
  open,
  zones,
  rfidCards,
  onClose,
  onSuccess,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Camera state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');

  // Step 1 & 2: e-KTP capture + OCR fields
  const [ktpPreview, setKtpPreview] = useState<string>('');
  const [ktpImageKey, setKtpImageKey] = useState<string>('');
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrConfidence, setOcrConfidence] = useState<number | null>(null);
  const [ocrWarnings, setOcrWarnings] = useState<string[]>([]);
  const [ocrRawText, setOcrRawText] = useState('');
  const [ocrNotKtp, setOcrNotKtp] = useState(false);
  const [showRawOcr, setShowRawOcr] = useState(false);
  const [nik, setNik] = useState('');
  const [fullName, setFullName] = useState('');
  const [birthPlaceDate, setBirthPlaceDate] = useState('');
  const [address, setAddress] = useState('');
  const [rtRw, setRtRw] = useState('');
  const [kelDesa, setKelDesa] = useState('');
  const [kecamatan, setKecamatan] = useState('');

  // Step 3: Visitor Portrait + Visit Access Assignment
  const [photoPreview, setPhotoPreview] = useState<string>('');
  const [company, setCompany] = useState('');
  const [phone, setPhone] = useState('');
  const [hostName, setHostName] = useState('');
  const [purpose, setPurpose] = useState('Business');
  const availableCards = rfidCards.filter((c) => c.status === 'AVAILABLE');
  const [rfidUid, setRfidUid] = useState('');
  const [selectedZones, setSelectedZones] = useState<string[]>(['zone-turnstile-01']);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('17:00');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setCameraReady(false);
  };

  // Reset form completely each time modal opens
  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }
    const now = new Date();
    const sTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const eDate = new Date(now.getTime() + 4 * 3600 * 1000);
    const eTime = `${String(eDate.getHours()).padStart(2, '0')}:${String(eDate.getMinutes()).padStart(2, '0')}`;

    setStep(1);
    setCameraError(null);
    setKtpPreview('');
    setKtpImageKey('');
    setOcrLoading(false);
    setOcrConfidence(null);
    setOcrWarnings([]);
    setOcrRawText('');
    setOcrNotKtp(false);
    setShowRawOcr(false);
    setNik('');
    setFullName('');
    setBirthPlaceDate('');
    setAddress('');
    setRtRw('');
    setKelDesa('');
    setKecamatan('');
    setPhotoPreview('');
    setCompany('');
    setPhone('');
    setHostName('');
    setPurpose('Business');
    setRfidUid(availableCards[0]?.uid || '');
    setSelectedZones(zones[0]?.id ? [zones[0].id] : ['zone-turnstile-01']);
    setStartTime(sTime);
    setEndTime(eTime);
    setSubmitError(null);
  }, [open]);

  // Keep RFID selection synced when inventory reloads
  useEffect(() => {
    if (open && !rfidUid && availableCards[0]?.uid) {
      setRfidUid(availableCards[0].uid);
    }
  }, [open, availableCards, rfidUid]);

  // Attach MediaStream AFTER <video> is mounted in DOM
  useEffect(() => {
    if (!cameraActive || !streamRef.current || !videoRef.current) return;
    const videoEl = videoRef.current;
    videoEl.srcObject = streamRef.current;
    const onLoaded = () => {
      videoEl
        .play()
        .then(() => setCameraReady(true))
        .catch(() => setCameraError('Unable to start webcam playback.'));
    };
    videoEl.addEventListener('loadedmetadata', onLoaded);
    if (videoEl.readyState >= 1) {
      onLoaded();
    }
    return () => {
      videoEl.removeEventListener('loadedmetadata', onLoaded);
    };
  }, [cameraActive, step]);

  useEffect(() => {
    return () => stopCamera();
  }, []);

  if (!open) return null;

  const startWebcam = async (deviceIdOverride?: string) => {
    setCameraError(null);
    setCameraReady(false);
    stopCamera();

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Browser camera API unavailable. Please upload an image file instead.');
      return;
    }

    try {
      const targetDevice = deviceIdOverride || selectedDeviceId;
      const videoConstraint: MediaTrackConstraints = targetDevice
        ? { deviceId: { exact: targetDevice }, width: { ideal: 1280 } }
        : { facingMode: step === 1 ? 'environment' : 'user', width: { ideal: 1280 } };

      const stream = await navigator.mediaDevices.getUserMedia({
        video: videoConstraint,
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);

      const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
      const cams = devices.filter((d) => d.kind === 'videoinput');
      setVideoDevices(cams);
      if (!selectedDeviceId && cams[0]?.deviceId) {
        setSelectedDeviceId(cams[0].deviceId);
      }
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? `Camera access failed (${err.message}). Please upload an image file instead.`
          : 'Webcam unavailable or permission denied. Please upload an image file.'
      );
      setCameraActive(false);
    }
  };

  const captureFromVideo = (target: 'ktp' | 'photo') => {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || video.videoWidth === 0) {
      setCameraError('Camera frame is still initializing. Wait a moment and try again.');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    stopCamera();
    if (target === 'ktp') {
      handleKtpImageReady(dataUrl);
    } else {
      setPhotoPreview(dataUrl);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, target: 'ktp' | 'photo') => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setSubmitError('Please select a valid PNG or JPEG image file.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (target === 'ktp') {
        handleKtpImageReady(dataUrl);
      } else {
        setPhotoPreview(dataUrl);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleKtpImageReady = async (dataUrl: string) => {
    setKtpPreview(dataUrl);
    setOcrLoading(true);
    setSubmitError(null);
    try {
      const res = await api.ocrKtp(dataUrl);
      setKtpImageKey(res.ktpImageKey);
      setOcrConfidence(res.confidence);
      setOcrWarnings(res.warnings || []);
      setOcrRawText(res.rawText || '');
      setOcrNotKtp(res.isValidKtp === false);
      if (res.nik) setNik(res.nik);
      if (res.fullName) setFullName(res.fullName);
      if (res.birthPlaceDate) setBirthPlaceDate(res.birthPlaceDate);
      if (res.address) setAddress(res.address);
      if (res.rtRw) setRtRw(res.rtRw);
      if (res.kelDesa) setKelDesa(res.kelDesa);
      if (res.kecamatan) setKecamatan(res.kecamatan);
      setStep(2);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'OCR extraction failed');
      setStep(2);
    } finally {
      setOcrLoading(false);
    }
  };

  const toggleZone = (zoneId: string) => {
    setSelectedZones((prev) =>
      prev.includes(zoneId) ? prev.filter((id) => id !== zoneId) : [...prev, zoneId]
    );
  };

  const handleSubmitFinal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const cleanNik = nik.replace(/\D/g, '');
    if (cleanNik.length !== 16) {
      setSubmitError('Valid 16-digit Indonesian NIK is required.');
      return;
    }
    if (!fullName.trim() || !company.trim() || !rfidUid) {
      setSubmitError('Full Name, Company, and an available RFID Card UID are required.');
      return;
    }

    const buildTodayIso = (hhmm: string) => {
      const [hh, mm] = hhmm.split(':').map(Number);
      const d = new Date();
      d.setHours(hh || 9, mm || 0, 0, 0);
      return d;
    };

    const fromDate = buildTodayIso(startTime);
    const untilDate = buildTodayIso(endTime);
    if (untilDate.getTime() <= fromDate.getTime()) {
      setSubmitError('End Time must be later than Start Time.');
      return;
    }

    const fullAddress = [address, rtRw ? `RT/RW ${rtRw}` : '', kelDesa, kecamatan]
      .filter(Boolean)
      .join(', ');

    setSubmitting(true);
    try {
      const created = await api.createVisitor({
        nik: cleanNik,
        fullName: fullName.trim(),
        birthPlaceDate: birthPlaceDate.trim(),
        address: fullAddress,
        company: company.trim(),
        phone: phone.trim(),
        hostName: hostName.trim() || 'Reception Desk',
        purpose,
        rfidUid,
        zoneIds: selectedZones.length > 0 ? selectedZones : ['zone-turnstile-01'],
        validFrom: fromDate.toISOString(),
        validUntil: untilDate.toISOString(),
        ktpImageKey,
        ktpImageBase64: !ktpImageKey ? ktpPreview : undefined,
        photoBase64: photoPreview || undefined,
      });
      stopCamera();
      onSuccess(created.visitorId);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to register visitor');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#1E1B39]/45 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-[#EAE7F2] shadow-2xl w-full max-w-3xl overflow-hidden my-6">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-[#F0EDF7] bg-[#FAF9FD] flex items-center justify-between">
          <div>
            <h2 className="text-[18px] font-bold text-[#1E1B39]">
              Register Visitor — e-KTP & RFID Onboarding
            </h2>
            <p className="text-[12px] text-[#6E6A85]">
              3-step webcam capture, Vision e-KTP OCR, and zone clearance assignment
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="w-8 h-8 rounded-full border border-[#EAE7F2] bg-white flex items-center justify-center text-[#6E6A85] hover:text-[#1E1B39] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Stepper Bar */}
        <div className="px-6 py-3 border-b border-[#F2EFF9] flex items-center gap-4 text-[12.5px]">
          {[
            { id: 1 as const, label: '1. Capture e-KTP', icon: Camera },
            { id: 2 as const, label: '2. Verify OCR Fields', icon: FileText },
            { id: 3 as const, label: '3. Photo & Access', icon: UserCheck },
          ].map((s) => {
            const Icon = s.icon;
            const active = step === s.id;
            const done = step > s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  stopCamera();
                  setStep(s.id);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#7C6EE6] text-white'
                    : done
                      ? 'bg-[#E8F8EE] text-[#15803D]'
                      : 'bg-[#F4F3F8] text-[#6E6A85]'
                }`}
              >
                {done ? <Check className="w-3.5 h-3.5" /> : <Icon className="w-3.5 h-3.5" />}
                {s.label}
              </button>
            );
          })}
        </div>

        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {submitError && (
            <div className="rounded-xl bg-[#FEECEC] border border-[#FECACA] px-4 py-2.5 text-[12.5px] font-medium text-[#DC2626]">
              {submitError}
            </div>
          )}

          {/* STEP 1: Capture e-KTP */}
          {step === 1 && (
            <div className="space-y-4">
              {cameraActive && videoDevices.length > 1 && (
                <div className="flex items-center justify-end gap-2 text-[12px]">
                  <span className="text-[#6E6A85]">Camera Source:</span>
                  <select
                    value={selectedDeviceId}
                    onChange={(e) => {
                      setSelectedDeviceId(e.target.value);
                      startWebcam(e.target.value);
                    }}
                    className="rounded-lg border border-[#EAE7F2] px-2.5 py-1 text-[12px] bg-white"
                  >
                    {videoDevices.map((d, idx) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label || `Camera ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="relative rounded-2xl border-2 border-dashed border-[#D6D0EC] bg-[#FAF9FD] overflow-hidden min-h-[260px] flex flex-col items-center justify-center p-4">
                {cameraActive ? (
                  <div className="relative w-full max-w-md aspect-[1.58/1] rounded-xl overflow-hidden bg-black">
                    <video ref={videoRef} playsInline muted autoPlay className="w-full h-full object-cover" />
                    <div className="absolute inset-4 border-2 border-white/80 rounded-xl pointer-events-none flex items-end justify-center pb-2">
                      <span className="bg-black/60 text-white text-[11px] px-2.5 py-0.5 rounded-full">
                        Align Indonesian e-KTP inside frame
                      </span>
                    </div>
                  </div>
                ) : ktpPreview ? (
                  <img
                    src={ktpPreview}
                    alt="Captured e-KTP"
                    className="max-h-56 rounded-xl border border-[#EAE7F2] object-contain"
                  />
                ) : (
                  <div className="text-center space-y-2 py-6">
                    <FileText className="w-10 h-10 text-[#7C6EE6] mx-auto" />
                    <p className="text-[14px] font-semibold text-[#1E1B39]">
                      Scan Visitor e-KTP via Webcam or Upload Image
                    </p>
                    <p className="text-[12px] text-[#6E6A85] max-w-md">
                      Vision OCR automatically extracts NIK, Nama, Tempat/Tgl Lahir, and Alamat, then stores the scan in RustFS.
                    </p>
                  </div>
                )}

                {ocrLoading && (
                  <div className="absolute inset-0 bg-white/85 backdrop-blur-xs flex flex-col items-center justify-center gap-2">
                    <Loader2 className="w-7 h-7 text-[#7C6EE6] animate-spin" />
                    <span className="text-[13px] font-semibold text-[#1E1B39]">
                      Running Sharp image normalization &amp; Vision e-KTP OCR...
                    </span>
                  </div>
                )}
              </div>

              {cameraError && (
                <p className="text-[12px] text-[#B45309] bg-[#FEF3C7] rounded-xl px-3 py-2">
                  {cameraError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  {!cameraActive ? (
                    <button
                      type="button"
                      onClick={() => startWebcam()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C6EE6] text-white px-4 py-2 text-[13px] font-semibold cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      Open Webcam
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={!cameraReady}
                        onClick={() => captureFromVideo('ktp')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A34A] text-white px-4 py-2 text-[13px] font-semibold cursor-pointer disabled:opacity-50"
                      >
                        <Camera className="w-4 h-4" />
                        Capture e-KTP
                      </button>
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="rounded-xl border border-[#EAE7F2] bg-white px-3 py-2 text-[12.5px] font-medium text-[#6E6A85] cursor-pointer"
                      >
                        Cancel Camera
                      </button>
                    </>
                  )}

                  <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#EAE7F2] bg-white px-4 py-2 text-[13px] font-semibold text-[#1E1B39] hover:border-[#7C6EE6] cursor-pointer">
                    <Upload className="w-4 h-4 text-[#6E6A85]" />
                    Upload e-KTP Image
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleFileUpload(e, 'ktp')}
                    />
                  </label>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    stopCamera();
                    setStep(2);
                  }}
                  className="text-[12.5px] font-semibold text-[#6E6A85] hover:text-[#1E1B39] cursor-pointer"
                >
                  Enter manually →
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: Verify OCR Fields */}
          {step === 2 && (() => {
            const cleanNik = nik.replace(/\D/g, '');
            const prov = Number(cleanNik.slice(0, 2));
            const ddRaw = Number(cleanNik.slice(6, 8));
            const dd = ddRaw > 40 ? ddRaw - 40 : ddRaw;
            const mm = Number(cleanNik.slice(8, 10));
            const nikStructureOk =
              cleanNik.length === 16 && prov >= 11 && prov <= 96 && dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12;
            const hasAlerts =
              ocrNotKtp ||
              ocrWarnings.length > 0 ||
              (ocrConfidence !== null && ocrConfidence < 75) ||
              (cleanNik.length > 0 && !nikStructureOk);

            return (
            <div className="space-y-4">
              {ocrConfidence !== null && (
                <div
                  className={`rounded-xl border px-4 py-2.5 text-[12.5px] space-y-1.5 ${
                    hasAlerts
                      ? 'bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]'
                      : 'bg-[#E8F8EE] border-[#C6F0D6] text-[#15803D]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      {hasAlerts ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
                      {hasAlerts
                        ? 'OCR Extraction Needs Verification — Check highlighted fields'
                        : 'OCR Extraction Complete — Verify fields before continuing'}
                    </span>
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono-tabular font-semibold">Confidence: {ocrConfidence}%</span>
                      {ocrRawText && (
                        <button
                          type="button"
                          onClick={() => setShowRawOcr((v) => !v)}
                          className="underline font-semibold cursor-pointer"
                        >
                          {showRawOcr ? 'Hide Raw' : 'Raw OCR'}
                        </button>
                      )}
                    </div>
                  </div>
                  {ocrWarnings.length > 0 && (
                    <ul className="list-disc pl-5 text-[11.5px] space-y-0.5">
                      {ocrWarnings.map((w, idx) => (
                        <li key={idx}>{w}</li>
                      ))}
                    </ul>
                  )}
                  {showRawOcr && ocrRawText && (
                    <pre className="mt-1.5 max-h-28 overflow-auto rounded-lg bg-white/80 p-2 text-[11px] font-mono text-[#1E1B39] whitespace-pre-wrap">
                      {ocrRawText}
                    </pre>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11.5px] font-semibold text-[#6E6A85] mb-1">
                    NIK (16 Digits) *
                  </label>
                  <input
                    type="text"
                    maxLength={16}
                    value={nik}
                    onChange={(e) => setNik(e.target.value.replace(/\D/g, ''))}
                    placeholder="16-digit NIK"
                    className={`w-full rounded-xl border px-3 py-2 font-mono-tabular text-[13px] text-[#1E1B39] focus:outline-none ${
                      cleanNik.length > 0 && !nikStructureOk
                        ? 'border-[#F59E0B] bg-[#FFFBEB]'
                        : 'border-[#EAE7F2] focus:border-[#7C6EE6]'
                    }`}
                  />
                  {cleanNik.length > 0 && (
                    <p className={`mt-1 text-[11px] font-medium ${nikStructureOk ? 'text-[#15803D]' : 'text-[#B45309]'}`}>
                      {nikStructureOk
                        ? 'Valid 16-digit Indonesian NIK format'
                        : cleanNik.length < 16
                          ? `${cleanNik.length}/16 digits entered`
                          : 'NIK province/birth-date digits look unusual — please verify'}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-[11.5px] font-semibold text-[#6E6A85] mb-1">
                    Nama Lengkap *
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Full name as on e-KTP"
                    className="w-full rounded-xl border border-[#EAE7F2] px-3 py-2 text-[13px] text-[#1E1B39] focus:outline-none focus:border-[#7C6EE6]"
                  />
                </div>
                <div>
                  <label className="block text-[11.5px] font-semibold text-[#6E6A85] mb-1">
                    Tempat / Tgl Lahir
                  </label>
                  <input
                    type="text"
                    value={birthPlaceDate}
                    onChange={(e) => setBirthPlaceDate(e.target.value)}
                    placeholder="City, DD-MM-YYYY"
                    className="w-full rounded-xl border border-[#EAE7F2] px-3 py-2 text-[13px] text-[#1E1B39] focus:outline-none focus:border-[#7C6EE6]"
                  />
                </div>
                <div>
                  <label className="block text-[11.5px] font-semibold text-[#6E6A85] mb-1">
                    Alamat
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Street address"
                    className="w-full rounded-xl border border-[#EAE7F2] px-3 py-2 text-[13px] text-[#1E1B39] focus:outline-none focus:border-[#7C6EE6]"
                  />
                </div>
                <div>
                  <label className="block text-[11.5px] font-semibold text-[#6E6A85] mb-1">
                    RT / RW
                  </label>
                  <input
                    type="text"
                    value={rtRw}
                    onChange={(e) => setRtRw(e.target.value)}
                    placeholder="004/008"
                    className="w-full rounded-xl border border-[#EAE7F2] px-3 py-2 font-mono-tabular text-[13px] text-[#1E1B39] focus:outline-none focus:border-[#7C6EE6]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11.5px] font-semibold text-[#6E6A85] mb-1">
                      Kel / Desa
                    </label>
                    <input
                      type="text"
                      value={kelDesa}
                      onChange={(e) => setKelDesa(e.target.value)}
                      placeholder="Kelurahan"
                      className="w-full rounded-xl border border-[#EAE7F2] px-3 py-2 text-[13px] text-[#1E1B39] focus:outline-none focus:border-[#7C6EE6]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11.5px] font-semibold text-[#6E6A85] mb-1">
                      Kecamatan
                    </label>
                    <input
                      type="text"
                      value={kecamatan}
                      onChange={(e) => setKecamatan(e.target.value)}
                      placeholder="Kecamatan"
                      className="w-full rounded-xl border border-[#EAE7F2] px-3 py-2 text-[13px] text-[#1E1B39] focus:outline-none focus:border-[#7C6EE6]"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="rounded-xl border border-[#EAE7F2] px-4 py-2 text-[13px] font-semibold text-[#4B4665] cursor-pointer"
                >
                  ← Re-scan e-KTP
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="rounded-xl bg-[#7C6EE6] hover:bg-[#6A5CD6] text-white px-5 py-2 text-[13px] font-semibold cursor-pointer"
                >
                  Continue to Photo & Access →
                </button>
              </div>
            </div>
            );
          })()}

          {/* STEP 3: Capture Visitor Photo & Assign Access */}
          {step === 3 && (
            <form onSubmit={handleSubmitFinal} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                <div className="md:col-span-4 space-y-2.5">
                  <label className="block text-[11.5px] font-semibold text-[#6E6A85]">
                    Visitor Portrait (RustFS)
                  </label>
                  <div className="w-full aspect-square rounded-2xl border border-[#EAE7F2] bg-[#FAF9FD] overflow-hidden flex items-center justify-center relative">
                    {cameraActive ? (
                      <video ref={videoRef} playsInline muted autoPlay className="w-full h-full object-cover" />
                    ) : photoPreview ? (
                      <img src={photoPreview} alt="Visitor portrait" className="w-full h-full object-cover" />
                    ) : (
                      <div className="text-center p-4 text-[12px] text-[#6E6A85]">
                        Capture portrait via webcam or upload photo for Face Recog enrollment
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {!cameraActive ? (
                      <button
                        type="button"
                        onClick={() => startWebcam()}
                        className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl border border-[#EAE7F2] bg-white px-2.5 py-1.5 text-[12px] font-semibold text-[#1E1B39] hover:border-[#7C6EE6] cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        Webcam
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!cameraReady}
                        onClick={() => captureFromVideo('photo')}
                        className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-[#16A34A] text-white px-2.5 py-1.5 text-[12px] font-semibold cursor-pointer disabled:opacity-50"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        Snap
                      </button>
                    )}
                    <label className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl border border-[#EAE7F2] bg-white px-2.5 py-1.5 text-[12px] font-semibold text-[#1E1B39] hover:border-[#7C6EE6] cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      Upload
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleFileUpload(e, 'photo')}
                      />
                    </label>
                  </div>
                </div>

                <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11.5px] font-semibold text-[#6E6A85] mb-1">
                      Company *
                    </label>
                    <input
                      type="text"
                      required
                      value={company}
                      onChange={(e) => setCompany(e.target.value)}
                      placeholder="Organization name"
                      className="w-full rounded-xl border border-[#EAE7F2] px-3 py-2 text-[13px] text-[#1E1B39] focus:outline-none focus:border-[#7C6EE6]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11.5px] font-semibold text-[#6E6A85] mb-1">
                      Phone Number
                    </label>
                    <input
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+62 812-xxxx-xxxx"
                      className="w-full rounded-xl border border-[#EAE7F2] px-3 py-2 font-mono-tabular text-[13px] text-[#1E1B39] focus:outline-none focus:border-[#7C6EE6]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11.5px] font-semibold text-[#6E6A85] mb-1">
                      Host Name
                    </label>
                    <input
                      type="text"
                      value={hostName}
                      onChange={(e) => setHostName(e.target.value)}
                      placeholder="Host employee & division"
                      className="w-full rounded-xl border border-[#EAE7F2] px-3 py-2 text-[13px] text-[#1E1B39] focus:outline-none focus:border-[#7C6EE6]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11.5px] font-semibold text-[#6E6A85] mb-1">
                      Purpose
                    </label>
                    <select
                      value={purpose}
                      onChange={(e) => setPurpose(e.target.value)}
                      className="w-full rounded-xl border border-[#EAE7F2] bg-white px-3 py-2 text-[13px] text-[#1E1B39] focus:outline-none focus:border-[#7C6EE6]"
                    >
                      <option value="Business">Business</option>
                      <option value="Vendor">Vendor</option>
                      <option value="Interview">Interview</option>
                      <option value="Guest">Guest</option>
                      <option value="Maintenance">Maintenance</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11.5px] font-semibold text-[#6E6A85] mb-1">
                      Assign RFID Card UID *
                    </label>
                    <select
                      value={rfidUid}
                      onChange={(e) => setRfidUid(e.target.value)}
                      required
                      className="w-full rounded-xl border border-[#EAE7F2] bg-white px-3 py-2 font-mono-tabular text-[13px] text-[#1E1B39] focus:outline-none focus:border-[#7C6EE6]"
                    >
                      {availableCards.length === 0 ? (
                        <option value="">No available RFID badges in inventory</option>
                      ) : (
                        availableCards.map((c) => (
                          <option key={c.uid} value={c.uid}>
                            {c.uid} — {c.label}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11.5px] font-semibold text-[#6E6A85] mb-1">
                        Start (WIB)
                      </label>
                      <input
                        type="time"
                        value={startTime}
                        onChange={(e) => setStartTime(e.target.value)}
                        className="w-full rounded-xl border border-[#EAE7F2] px-2.5 py-2 font-mono-tabular text-[13px] text-[#1E1B39]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11.5px] font-semibold text-[#6E6A85] mb-1">
                        End (WIB)
                      </label>
                      <input
                        type="time"
                        value={endTime}
                        onChange={(e) => setEndTime(e.target.value)}
                        className="w-full rounded-xl border border-[#EAE7F2] px-2.5 py-2 font-mono-tabular text-[13px] text-[#1E1B39]"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[11.5px] font-semibold text-[#6E6A85] mb-1.5">
                  Eligible Rooms & Access Zones
                </label>
                <div className="flex flex-wrap gap-2">
                  {zones.map((z) => {
                    const checked = selectedZones.includes(z.id);
                    return (
                      <button
                        key={z.id}
                        type="button"
                        onClick={() => toggleZone(z.id)}
                        className={`rounded-full border px-3 py-1 text-[12px] font-medium transition-colors cursor-pointer ${
                          checked
                            ? 'bg-[#EFECFD] border-[#7C6EE6] text-[#3D347F] font-semibold'
                            : 'bg-white border-[#EAE7F2] text-[#6E6A85] hover:border-[#C7BFE8]'
                        }`}
                      >
                        {checked ? '✓ ' : ''}
                        {z.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-[#F0EDF7]">
                <button
                  type="button"
                  onClick={() => {
                    stopCamera();
                    setStep(2);
                  }}
                  className="rounded-xl border border-[#EAE7F2] px-4 py-2 text-[13px] font-semibold text-[#4B4665] cursor-pointer"
                >
                  ← Back to OCR Fields
                </button>
                <button
                  type="submit"
                  disabled={submitting || availableCards.length === 0}
                  className="rounded-xl bg-[#7C6EE6] hover:bg-[#6A5CD6] text-white px-6 py-2 text-[13px] font-semibold shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Saving & Issuing RFID...' : 'Save & Issue Visitor Pass'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
