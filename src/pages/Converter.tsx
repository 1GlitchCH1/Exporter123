import { useRef, useState, useCallback } from "react";
import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile, toBlobURL } from "@ffmpeg/util";

type Stage = "idle" | "loading-ffmpeg" | "ready" | "converting" | "done" | "error";

export default function Converter() {
  const ffmpegRef = useRef<FFmpeg | null>(null);
  const [stage, setStage] = useState<Stage>("idle");
  const [fileName, setFileName] = useState<string>("");
  const [progress, setProgress] = useState(0);
  const [outputUrl, setOutputUrl] = useState<string>("");
  const [outputName, setOutputName] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadFFmpeg = async () => {
    if (ffmpegRef.current) return ffmpegRef.current;
    setStage("loading-ffmpeg");
    const ffmpeg = new FFmpeg();
    const baseURL = "https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm";
    await ffmpeg.load({
      coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, "text/javascript"),
      wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, "application/wasm"),
    });
    ffmpegRef.current = ffmpeg;
    return ffmpeg;
  };

  const processFile = useCallback(async (file: File) => {
    setFileName(file.name);
    setProgress(0);
    setOutputUrl("");
    setErrorMsg("");

    try {
      const ffmpeg = await loadFFmpeg();
      setStage("converting");

      ffmpeg.on("progress", ({ progress: p }) => {
        setProgress(Math.round(p * 100));
      });

      const inputData = await fetchFile(file);
      const inputExt = file.name.split(".").pop() || "mp4";
      const inputFileName = `input.${inputExt}`;
      const outputFileName = `output_converted.mp4`;

      await ffmpeg.writeFile(inputFileName, inputData);

      await ffmpeg.exec([
        "-i", inputFileName,
        "-c:v", "libx264",
        "-preset", "fast",
        "-crf", "18",
        "-c:a", "aac",
        "-b:a", "192k",
        "-movflags", "+faststart",
        "-y",
        outputFileName,
      ]);

      const data = await ffmpeg.readFile(outputFileName);
      const blob = new Blob([data], { type: "video/mp4" });
      const url = URL.createObjectURL(blob);

      const baseName = file.name.replace(/\.[^.]+$/, "");
      setOutputName(`${baseName}_exported.mp4`);
      setOutputUrl(url);
      setStage("done");
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setErrorMsg(msg);
      setStage("error");
    }
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(true);
  };

  const handleDragLeave = () => setDragging(false);

  const reset = () => {
    if (outputUrl) URL.revokeObjectURL(outputUrl);
    setStage("idle");
    setFileName("");
    setProgress(0);
    setOutputUrl("");
    setOutputName("");
    setErrorMsg("");
    if (inputRef.current) inputRef.current.value = "";
  };

  return (
    <div className="min-h-screen bg-[#0f0f13] text-white flex flex-col items-center justify-center px-4">
      <div className="w-full max-w-lg">
        <div className="mb-8 text-center">
          <div className="inline-flex items-center gap-2 mb-3">
            <div className="w-8 h-8 rounded-lg bg-violet-600 flex items-center justify-center">
              <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5 text-white" stroke="currentColor" strokeWidth={2}>
                <polygon points="5 3 19 12 5 21 5 3" fill="currentColor" stroke="none" />
              </svg>
            </div>
            <span className="text-lg font-semibold text-white tracking-tight">CapCut Exporter</span>
          </div>
          <p className="text-sm text-zinc-400">
            Конвертирует предобработанное видео CapCut в стандартный MP4
          </p>
        </div>

        {(stage === "idle" || stage === "loading-ffmpeg" || stage === "ready") && (
          <div
            className={`border-2 border-dashed rounded-2xl p-10 text-center cursor-pointer transition-all duration-200 ${
              dragging
                ? "border-violet-500 bg-violet-500/10"
                : "border-zinc-700 bg-zinc-900/50 hover:border-zinc-500 hover:bg-zinc-900"
            }`}
            onClick={() => inputRef.current?.click()}
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
          >
            <input
              ref={inputRef}
              type="file"
              accept="video/*,.mp4,.mov,.avi,.mkv"
              className="hidden"
              onChange={handleFileChange}
            />
            <div className="flex flex-col items-center gap-3">
              <div className="w-14 h-14 rounded-xl bg-zinc-800 flex items-center justify-center">
                <svg viewBox="0 0 24 24" fill="none" className="w-7 h-7 text-zinc-400" stroke="currentColor" strokeWidth={1.5}>
                  <path d="M12 16V8m0 0-3 3m3-3 3 3" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M3 15v3a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3" strokeLinecap="round"/>
                </svg>
              </div>
              <div>
                <p className="text-white font-medium">Перетащи видео сюда</p>
                <p className="text-zinc-500 text-sm mt-1">или нажми чтобы выбрать файл</p>
              </div>
              <p className="text-xs text-zinc-600">MP4, MOV, AVI, MKV</p>
            </div>
          </div>
        )}

        {stage === "loading-ffmpeg" && (
          <div className="rounded-2xl bg-zinc-900 border border-zinc-800 p-8 text-center">
            <div className="w-10 h-10 rounded-full border-2 border-violet-600 border-t-transparent animate-spin mx-auto mb-4" />
            <p className="text-white font-medium">Загружаем FFmpeg...</p>
            <p className="text-zinc-500 text-sm mt-1">Первый запуск занимает ~10 секунд</p>
          </div>
        )}

        {stage === "converting" && (
          <div className="rounded-2xl bg-zinc-900 border border-zinc-800 p-8">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-9 h-9 rounded-lg bg-zinc-800 flex items-center justify-center flex-shrink-0">
                <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5 text-zinc-300" stroke="currentColor" strokeWidth={1.5}>
                  <path d="m15.75 10.5 4.72-4.72a.75.75 0 0 1 1.28.53v11.38a.75.75 0 0 1-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 0 0 2.25-2.25v-9A2.25 2.25 0 0 0 13.5 5.25h-9A2.25 2.25 0 0 0 2.25 7.5v9A2.25 2.25 0 0 0 4.5 18.75Z" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </div>
              <div className="min-w-0">
                <p className="text-white font-medium text-sm truncate">{fileName}</p>
                <p className="text-zinc-500 text-xs">Конвертация...</p>
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-xs text-zinc-400">
                <span>Прогресс</span>
                <span>{progress}%</span>
              </div>
              <div className="h-2 bg-zinc-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-violet-600 rounded-full transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
            <p className="text-xs text-zinc-600 mt-4 text-center">
              Не закрывай вкладку во время конвертации
            </p>
          </div>
        )}

        {stage === "done" && (
          <div className="rounded-2xl bg-zinc-900 border border-zinc-800 p-8 text-center">
            <div className="w-14 h-14 rounded-full bg-emerald-500/15 flex items-center justify-center mx-auto mb-4">
              <svg viewBox="0 0 24 24" fill="none" className="w-7 h-7 text-emerald-400" stroke="currentColor" strokeWidth={2}>
                <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
            <p className="text-white font-semibold text-lg mb-1">Готово!</p>
            <p className="text-zinc-400 text-sm mb-6">Видео успешно конвертировано в стандартный H.264 MP4</p>
            <a
              href={outputUrl}
              download={outputName}
              className="inline-flex items-center gap-2 bg-violet-600 hover:bg-violet-500 text-white font-medium px-6 py-3 rounded-xl transition-colors duration-150"
            >
              <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" stroke="currentColor" strokeWidth={2}>
                <path d="M12 16V8m0 8-3-3m3 3 3-3M3 15v3a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              Скачать {outputName}
            </a>
            <div className="mt-4">
              <button
                onClick={reset}
                className="text-zinc-500 hover:text-zinc-300 text-sm transition-colors"
              >
                Конвертировать ещё одно видео
              </button>
            </div>
          </div>
        )}

        {stage === "error" && (
          <div className="rounded-2xl bg-zinc-900 border border-red-900/50 p-8 text-center">
            <div className="w-14 h-14 rounded-full bg-red-500/15 flex items-center justify-center mx-auto mb-4">
              <svg viewBox="0 0 24 24" fill="none" className="w-7 h-7 text-red-400" stroke="currentColor" strokeWidth={2}>
                <path d="M6 18 18 6M6 6l12 12" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
            <p className="text-white font-semibold text-lg mb-2">Ошибка конвертации</p>
            <p className="text-red-400 text-xs font-mono bg-red-950/30 rounded-lg px-3 py-2 mb-6 break-all">
              {errorMsg}
            </p>
            <button
              onClick={reset}
              className="inline-flex items-center gap-2 bg-zinc-800 hover:bg-zinc-700 text-white font-medium px-5 py-2.5 rounded-xl transition-colors"
            >
              Попробовать снова
            </button>
          </div>
        )}

        <div className="mt-8 rounded-xl bg-zinc-900/60 border border-zinc-800 p-4">
          <p className="text-xs font-medium text-zinc-400 mb-2">Как это работает</p>
          <ul className="space-y-1.5 text-xs text-zinc-500">
            <li className="flex items-start gap-2">
              <span className="text-violet-500 mt-0.5">•</span>
              Видео обрабатывается прямо в браузере через FFmpeg WebAssembly
            </li>
            <li className="flex items-start gap-2">
              <span className="text-violet-500 mt-0.5">•</span>
              Ничего не загружается в интернет — всё локально
            </li>
            <li className="flex items-start gap-2">
              <span className="text-violet-500 mt-0.5">•</span>
              Перекодирует в H.264 + AAC — формат совместимый со всеми плеерами
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
