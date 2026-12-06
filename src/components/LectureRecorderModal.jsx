import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Mic,
  Square,
  UploadCloud,
  RefreshCw,
  Sparkles,
  CheckCircle2,
  FileAudio,
  ListOrdered,
  FileText,
  Layers,
} from 'lucide-react';
import { callAiApi, QuotaExceededError } from '../utils/apiClient.js';
import { splitAudioIntoChunks, blobToDataUrl, MAX_CHUNK_BYTES } from '../utils/audioChunker.js';

export default function LectureRecorderModal({
  isOpen,
  onClose,
  theme = 'dark',
  examDescription = '',
  onSaveAsLesson,
  onQuotaExceeded,
}) {
  const [lectureTitle, setLectureTitle] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [audioBlob, setAudioBlob] = useState(null);
  const [audioFileName, setAudioFileName] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [pipelineStage, setPipelineStage] = useState(0); // 0=idle, 1=split, 2=whisper, 3=outline, 4=write, 5=done
  const [statusMessage, setStatusMessage] = useState('');
  const [chunkProgress, setChunkProgress] = useState({ current: 0, total: 0 });
  const [liveOutline, setLiveOutline] = useState(null);
  const [result, setResult] = useState(null);
  const [activeResultTab, setActiveResultTab] = useState('notes'); // 'notes' | 'outline' | 'transcript'
  const [errorMsg, setErrorMsg] = useState('');

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!isRecording) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }
    timerRef.current = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(timerRef.current);
  }, [isRecording]);

  const startRecording = async () => {
    setErrorMsg('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const mr = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mimeType });
        setAudioBlob(blob);
        setAudioFileName(
          `Lezione_registrata_${new Date().toLocaleTimeString('it-IT').replace(/:/g, '-')}.${mimeType.includes('mp4') ? 'm4a' : 'webm'}`
        );
      };
      mediaRecorderRef.current = mr;
      mr.start(1000);
      setElapsedSec(0);
      setAudioBlob(null);
      setResult(null);
      setLiveOutline(null);
      setIsRecording(true);
    } catch {
      setErrorMsg('Impossibile accedere al microfono. Verifica i permessi del browser.');
    }
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
    setIsRecording(false);
  };

  const handleFilePick = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 150 * 1024 * 1024) {
      setErrorMsg('File audio troppo grande (max 150 MB).');
      return;
    }
    setErrorMsg('');
    setAudioBlob(file);
    setAudioFileName(file.name);
    setResult(null);
    setLiveOutline(null);
  };

  const handleTranscribeAndStructure = async () => {
    if (!audioBlob) return;
    setErrorMsg('');
    setIsProcessing(true);
    setResult(null);
    setLiveOutline(null);
    setPipelineStage(1);
    setStatusMessage('Preparazione e divisione audio in blocchi da ≤ 3 MB...');
    setChunkProgress({ current: 0, total: 0 });

    try {
      // -------------------------------------------------------------
      // FASE 1: SPLIT IN BLOCCHI DA <= 3 MB NEL BROWSER
      // -------------------------------------------------------------
      const chunks = await splitAudioIntoChunks(audioBlob, MAX_CHUNK_BYTES);
      if (!chunks || chunks.length === 0) {
        throw new Error('Impossibile leggere il file audio selezionato.');
      }

      // -------------------------------------------------------------
      // FASE 2: INVIO SEQUENZIALE A WHISPER (1 BLOCCO ALLA VOLTA) E UNIONE
      // -------------------------------------------------------------
      setPipelineStage(2);
      setChunkProgress({ current: 0, total: chunks.length });
      const transcriptParts = [];
      let previousContext = '';

      for (let i = 0; i < chunks.length; i++) {
        const ch = chunks[i];
        const sizeMb = (ch.sizeBytes / (1024 * 1024)).toFixed(2);
        setChunkProgress({ current: i + 1, total: chunks.length });
        setStatusMessage(
          `Trascrizione audio: blocco ${i + 1} di ${chunks.length} (${sizeMb} MB)...`
        );

        const base64 = await blobToDataUrl(ch.blob);
        const trData = await callAiApi({
          action: 'transcribe_lecture_chunk',
          topicTitle: lectureTitle.trim() || audioFileName || 'Sbobina Lezione in Aula',
          examDescription,
          audioBase64: base64,
          audioMimeType: ch.mimeType,
          chunkIndex: i,
          totalChunks: chunks.length,
          previousContext,
        });

        const partText = (trData?.text || '').trim();
        if (partText) {
          transcriptParts.push(partText);
          previousContext = partText.slice(-260);
        }
      }

      const fullTranscript = transcriptParts.join('\n\n').trim();
      if (!fullTranscript) {
        throw new Error('Non è stato rilevato parlato comprensibile in questo audio.');
      }

      // -------------------------------------------------------------
      // FASE 3: GENERAZIONE INDICE INTERNO DALLA TRASCRIZIONE UNITA
      // -------------------------------------------------------------
      setPipelineStage(3);
      setStatusMessage('Creazione dell’Indice Interno dalla trascrizione unita...');

      const outlineData = await callAiApi({
        action: 'lecture_build_outline',
        topicTitle: lectureTitle.trim() || audioFileName || 'Sbobina Lezione in Aula',
        examDescription,
        transcriptText: fullTranscript,
      });

      const outline = outlineData?.outline || null;
      setLiveOutline(outline);

      // -------------------------------------------------------------
      // FASE 4: STESURA FILE FINALE DI STUDIO DALL'INDICE INTERNO
      // -------------------------------------------------------------
      setPipelineStage(4);
      const sections = Array.isArray(outline?.sections) ? outline.sections : [];
      let finalNotes = '';

      if (sections.length > 5) {
        // Lezione molto lunga: scriviamo in 2 blocchi sequenziali per evitare timeout
        const mid = Math.ceil(sections.length / 2);
        const firstHalf = sections.slice(0, mid);
        const secondHalf = sections.slice(mid);

        setStatusMessage(`Stesura file di studio: parte 1 di 2 (${firstHalf.length} sezioni)...`);
        const part1 = await callAiApi({
          action: 'lecture_write_notes',
          topicTitle: lectureTitle.trim() || outline?.title || 'Sbobina Lezione',
          examDescription,
          transcriptText: fullTranscript,
          outline,
          sectionBatch: firstHalf,
          includeIntro: true,
          includeQuiz: false,
        });

        setStatusMessage(`Stesura file di studio: parte 2 di 2 (${secondHalf.length} sezioni + Verifica)...`);
        const part2 = await callAiApi({
          action: 'lecture_write_notes',
          topicTitle: lectureTitle.trim() || outline?.title || 'Sbobina Lezione',
          examDescription,
          transcriptText: fullTranscript,
          outline,
          sectionBatch: secondHalf,
          includeIntro: false,
          includeQuiz: true,
        });

        finalNotes = `${(part1?.notes || '').trim()}\n\n${(part2?.notes || '').trim()}`.trim();
      } else {
        setStatusMessage('Stesura del file finale di studio dall’Indice Interno...');
        const notesData = await callAiApi({
          action: 'lecture_write_notes',
          topicTitle: lectureTitle.trim() || outline?.title || 'Sbobina Lezione',
          examDescription,
          transcriptText: fullTranscript,
          outline,
          includeIntro: true,
          includeQuiz: true,
        });
        finalNotes = (notesData?.notes || '').trim();
      }

      setPipelineStage(5);
      setStatusMessage('Sbobina completata!');
      setActiveResultTab('notes');
      setResult({
        title: lectureTitle.trim() || outline?.title || `Sbobina — ${new Date().toLocaleDateString('it-IT')}`,
        outline,
        transcript: fullTranscript,
        notes: finalNotes || fullTranscript,
        chunksCount: chunks.length,
      });
    } catch (err) {
      if (err instanceof QuotaExceededError) {
        onQuotaExceeded?.(err.message);
        onClose();
      } else {
        setErrorMsg(err.message || 'Errore nella sbobinatura della lezione.');
      }
      setPipelineStage(0);
    } finally {
      setIsProcessing(false);
    }
  };

  if (!isOpen) return null;

  const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
  const ss = String(elapsedSec % 60).padStart(2, '0');
  const fileSizeMb = audioBlob ? (audioBlob.size / (1024 * 1024)).toFixed(2) : '0';

  const progressPct =
    pipelineStage === 1
      ? 10
      : pipelineStage === 2
        ? 15 + Math.round(((chunkProgress.current || 0) / Math.max(1, chunkProgress.total || 1)) * 45)
        : pipelineStage === 3
          ? 72
          : pipelineStage === 4
            ? 88
            : pipelineStage === 5
              ? 100
              : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
      <div
        className={`w-full max-w-2xl max-h-[90vh] flex flex-col rounded-3xl border shadow-2xl overflow-hidden ${
          theme === 'light'
            ? 'bg-white border-rose-200 text-slate-900'
            : 'bg-[#1c1018] border-[#3e2133] text-gray-100'
        }`}
      >
        {/* HEADER */}
        <div className="px-5 py-4 border-b border-slate-200/80 dark:border-[#3e2133] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-rose-600 to-indigo-600 text-white flex items-center justify-center shadow-md">
              <FileAudio size={20} />
            </div>
            <div>
              <h3 className="font-extrabold text-sm sm:text-base">Sbobina Lezione in Aula</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Divide l&apos;audio in blocchi leggeri, trascrive, crea l&apos;indice e scrive il file di studio
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (isRecording) stopRecording();
              onClose();
            }}
            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-[#2b1824] transition"
          >
            <X size={16} />
          </button>
        </div>

        {/* BODY */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-semibold">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold mb-1.5 opacity-80">Titolo della lezione (opzionale)</label>
            <input
              type="text"
              value={lectureTitle}
              onChange={(e) => setLectureTitle(e.target.value)}
              disabled={isProcessing}
              placeholder="es. Lezione 4 — Insufficienza Venosa Cronica"
              className="w-full px-4 py-2.5 rounded-2xl text-xs sm:text-sm bg-slate-100 dark:bg-[#120a10] border border-slate-200 dark:border-[#3e2133] outline-none focus:border-indigo-500 disabled:opacity-60"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={isRecording ? stopRecording : startRecording}
              disabled={isProcessing}
              className={`p-5 rounded-2xl border-2 text-center space-y-2 transition disabled:opacity-40 ${
                isRecording
                  ? 'bg-rose-500/15 border-rose-500 text-rose-600 dark:text-rose-300 animate-pulse'
                  : 'bg-slate-50 dark:bg-[#120a10] border-slate-200 dark:border-[#3e2133] hover:border-indigo-500'
              }`}
            >
              {isRecording ? <Square size={24} className="mx-auto text-rose-500" /> : <Mic size={24} className="mx-auto text-indigo-500" />}
              <div className="text-xs font-extrabold">{isRecording ? `Ferma Registrazione (${mm}:${ss})` : 'Registra dal Vivo in Aula'}</div>
              <div className="text-[11px] opacity-70">{isRecording ? 'Registrazione attiva...' : 'Usa il microfono del dispositivo'}</div>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isRecording || isProcessing}
              className="p-5 rounded-2xl border-2 border-dashed border-slate-300 dark:border-[#3e2133] hover:border-indigo-500 bg-slate-50 dark:bg-[#120a10] text-center space-y-2 transition disabled:opacity-40"
            >
              <UploadCloud size={24} className="mx-auto text-indigo-500" />
              <div className="text-xs font-extrabold">Carica Audio (.mp3 / .m4a / .wav)</div>
              <div className="text-[11px] opacity-70">Anche lezioni lunghe (split automatico da 3 MB)</div>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*,.mp3,.m4a,.wav,.webm,.ogg"
              onChange={handleFilePick}
              className="hidden"
            />
          </div>

          {/* AUDIO PRONTO */}
          {audioBlob && !result && !isProcessing && (
            <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/30 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-bold truncate">Audio pronto: {audioFileName}</div>
                <div className="text-[11px] opacity-75">
                  Dimensione: {fileSizeMb} MB · Verrà diviso automaticamente in blocchi da ≤ 3 MB per la trascrizione
                </div>
              </div>
              <button
                type="button"
                onClick={handleTranscribeAndStructure}
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-md transition shrink-0"
              >
                <Sparkles size={14} />
                <span>Avvia Sbobinatura</span>
              </button>
            </div>
          )}

          {/* AVANZAMENTO PIPELINE 4 FASI */}
          {isProcessing && (
            <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/30 space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs font-bold">
                <span className="flex items-center gap-2 text-indigo-600 dark:text-indigo-300">
                  <RefreshCw size={14} className="animate-spin shrink-0" />
                  <span>{statusMessage}</span>
                </span>
                <span className="font-mono text-indigo-500">{progressPct}%</span>
              </div>

              <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-[#120a10] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-600 via-blue-500 to-emerald-500 transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] font-bold">
                {[
                  { id: 1, label: '1. Split ≤ 3 MB' },
                  {
                    id: 2,
                    label:
                      chunkProgress.total > 0
                        ? `2. Trascrizione (${chunkProgress.current}/${chunkProgress.total})`
                        : '2. Trascrizione',
                  },
                  { id: 3, label: '3. Indice Interno' },
                  { id: 4, label: '4. File di Studio' },
                ].map((s) => (
                  <div
                    key={s.id}
                    className={`px-2.5 py-1.5 rounded-xl border text-center transition ${
                      pipelineStage > s.id
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-300'
                        : pipelineStage === s.id
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                          : 'bg-slate-100/70 dark:bg-[#120a10] border-slate-200 dark:border-[#3e2133] opacity-60'
                    }`}
                  >
                    {s.label}
                  </div>
                ))}
              </div>

              {/* ANTEPRIMA LIVE DELL'INDICE APPENA GENERATO */}
              {liveOutline?.sections?.length > 0 && (
                <div className="p-3 rounded-xl bg-white/80 dark:bg-[#120a10]/80 border border-indigo-500/20 space-y-1.5">
                  <div className="text-[11px] font-extrabold text-indigo-500 flex items-center gap-1.5">
                    <ListOrdered size={13} />
                    <span>Indice Interno generato ({liveOutline.sections.length} sezioni):</span>
                  </div>
                  <ol className="list-decimal list-inside text-[11px] space-y-0.5 opacity-85">
                    {liveOutline.sections.map((sec, idx) => (
                      <li key={sec.id || idx} className="truncate">{sec.heading}</li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          )}

          {/* RISULTATO FINALE CON 3 TAB */}
          {result && (
            <div className="space-y-3">
              <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 size={16} />
                  <span>
                    File di studio pronto! ({result.chunksCount} {result.chunksCount === 1 ? 'blocco elaborato' : 'blocchi elaborati'})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onSaveAsLesson?.(result);
                    onClose();
                  }}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-md transition"
                >
                  Salva come Lezione nel Corso
                </button>
              </div>

              {/* SWITCHER TAB RISULTATO */}
              <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#120a10] border border-slate-200 dark:border-[#3e2133] w-fit">
                <button
                  type="button"
                  onClick={() => setActiveResultTab('notes')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                    activeResultTab === 'notes'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <FileText size={13} />
                  <span>File di Studio</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveResultTab('outline')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                    activeResultTab === 'outline'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <ListOrdered size={13} />
                  <span>Indice ({result.outline?.sections?.length || 0})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveResultTab('transcript')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition ${
                    activeResultTab === 'transcript'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-500 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Layers size={13} />
                  <span>Trascrizione Grezza</span>
                </button>
              </div>

              {activeResultTab === 'notes' && (
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#120a10] border border-slate-200 dark:border-[#3e2133] max-h-64 overflow-y-auto text-xs whitespace-pre-wrap leading-relaxed">
                  {result.notes}
                </div>
              )}

              {activeResultTab === 'outline' && (
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#120a10] border border-slate-200 dark:border-[#3e2133] max-h-64 overflow-y-auto space-y-3 text-xs">
                  {result.outline?.summary && (
                    <p className="italic opacity-80">{result.outline.summary}</p>
                  )}
                  {(result.outline?.sections || []).map((sec, idx) => (
                    <div key={sec.id || idx} className="space-y-1">
                      <div className="font-extrabold text-indigo-600 dark:text-indigo-300">
                        {idx + 1}. {sec.heading}
                      </div>
                      {Array.isArray(sec.keyPoints) && sec.keyPoints.length > 0 && (
                        <ul className="list-disc list-inside pl-2 space-y-0.5 opacity-85">
                          {sec.keyPoints.map((kp, kIdx) => (
                            <li key={kIdx}>{kp}</li>
                          ))}
                        </ul>
                      )}
                      {sec.teacherNotes && (
                        <div className="text-[11px] text-amber-600 dark:text-amber-300 pl-2">
                          ★ Nota docente: {sec.teacherNotes}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {activeResultTab === 'transcript' && (
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#120a10] border border-slate-200 dark:border-[#3e2133] max-h-64 overflow-y-auto text-xs whitespace-pre-wrap leading-relaxed opacity-90">
                  {result.transcript}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
