'use client';

import { useEffect, useRef, useState } from 'react';

export default function ScareCam() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ghostImgRef = useRef<HTMLImageElement | null>(null);
  const animFrameRef = useRef<number>(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const [phase, setPhase] = useState<'idle' | 'recording' | 'done'>('idle');
  const ghostStartedRef = useRef(false);
  const ghostOpacityRef = useRef(0);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      const img = new Image();
      img.src = '/ghost.png';
      await new Promise((res) => { img.onload = res; img.onerror = res; });
      ghostImgRef.current = img;

      setPhase('recording');
      startRecording(stream);
      startCountdown();
    } catch {
      alert('Nie udało się uruchomić kamery. Sprawdź uprawnienia.');
    }
  };

  const startRecording = (stream: MediaStream) => {
    const canvas = canvasRef.current!;
    const canvasStream = canvas.captureStream(30);
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';
    const recorder = new MediaRecorder(canvasStream, { mimeType });
    mediaRecorderRef.current = recorder;
    chunksRef.current = [];
    recorder.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
    recorder.onstop = saveVideo;
    recorder.start(100);
    drawLoop();
  };

  const drawLoop = () => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;

    const ctx = canvas.getContext('2d')!;

    const draw = () => {
      if (video.videoWidth) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }

      ctx.save();
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      ctx.restore();

      const ghost = ghostImgRef.current;
      const opacity = ghostOpacityRef.current;
      if (ghost && opacity > 0) {
        const ghostH = canvas.height * 0.85;
        const ghostW = (ghost.naturalWidth / ghost.naturalHeight) * ghostH;
        const peekOffset = ghostW * 0.5 * (1 - opacity);
        const x = canvas.width - ghostW + peekOffset + ghostW * 0.05;
        const y = canvas.height - ghostH;

        ctx.globalAlpha = Math.min(opacity * 2, 1);
        ctx.drawImage(ghost, x, y, ghostW, ghostH);
        ctx.globalAlpha = 1;
      }

      animFrameRef.current = requestAnimationFrame(draw);
    };
    draw();
  };

  const startCountdown = () => {
    let t = 5;
    const interval = setInterval(() => {
      t--;
      if (t <= 0) {
        clearInterval(interval);
        triggerScare();
      }
    }, 1000);
  };

  const triggerScare = () => {
    ghostStartedRef.current = true;
    let opacity = 0;
    const animate = () => {
      opacity = Math.min(opacity + 0.035, 1);
      ghostOpacityRef.current = opacity;
      if (opacity < 1) requestAnimationFrame(animate);
      else setTimeout(stopRecording, 5000);
    };
    requestAnimationFrame(animate);
  };

  const stopRecording = () => {
    cancelAnimationFrame(animFrameRef.current);
    mediaRecorderRef.current?.stop();
    const stream = videoRef.current?.srcObject as MediaStream;
    stream?.getTracks().forEach((t) => t.stop());
    setPhase('done');
  };

  const saveVideo = () => {
    const blob = new Blob(chunksRef.current, { type: 'video/webm' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `scare-${Date.now()}.webm`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const reset = () => {
    ghostStartedRef.current = false;
    ghostOpacityRef.current = 0;
    setPhase('idle');
  };

  useEffect(() => {
    return () => {
      cancelAnimationFrame(animFrameRef.current);
      const stream = videoRef.current?.srcObject as MediaStream;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <main className="relative w-screen h-screen bg-black flex items-center justify-center overflow-hidden">
      <video ref={videoRef} className="hidden" playsInline muted />
      <canvas
        ref={canvasRef}
        className="w-full h-full object-contain"
        style={{ display: phase === 'idle' ? 'none' : 'block' }}
      />

      {phase === 'idle' && (
        <div className="flex flex-col items-center gap-6 text-white px-8">
          <h1 className="text-4xl font-bold tracking-tight">👻 ScareCam</h1>
          <p className="text-gray-400 text-center max-w-xs text-lg">
            Pokaż znajomemu ekran. Po 5 sekundach spotkają kogoś nieoczekiwanego...
          </p>
          <button
            onClick={startCamera}
            className="px-10 py-5 bg-red-600 rounded-2xl text-2xl font-semibold hover:bg-red-500 active:scale-95 transition-all shadow-lg shadow-red-900"
          >
            Uruchom kamerę
          </button>
        </div>
      )}

      {phase === 'recording' && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-red-600/80 text-white px-4 py-2 rounded-full text-sm font-medium">
          ⏺ REC
        </div>
      )}

      {phase === 'done' && (
        <div className="absolute inset-0 bg-black/75 flex flex-col items-center justify-center text-white gap-5">
          <h2 className="text-3xl font-bold">Gotowe! 🎬</h2>
          <p className="text-gray-300 text-center">Nagranie zostało pobrane na Twoje urządzenie.</p>
          <button
            onClick={reset}
            className="px-8 py-4 bg-white text-black rounded-xl font-semibold hover:bg-gray-200 transition text-lg"
          >
            Zagraj znowu
          </button>
        </div>
      )}
    </main>
  );
}
