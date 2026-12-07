import logoImg from './logo.png';
import React, { useState, useEffect, useRef, Component } from 'react';
import { 
  Menu, 
  X, 
  Plus, 
  Send, 
  Paperclip, 
  FileText, 
  Trash2, 
  Sparkles, 
  BookOpen, 
  GraduationCap,
  MessageSquare,
  Calendar as CalendarIcon,
  ArrowRight,
  ArrowLeft,
  Sliders,
  CheckCircle2,
  UploadCloud,
  Globe,
  Clock,
  Target,
  FileCheck,
  FolderKanban,
  CheckSquare,
  Square,
  BookMarked,
  RefreshCw,
  ChevronRight,
  AlertTriangle,
  FileSearch,
  ShieldCheck,
  Check,
  Bot,
  Bold,
  Italic,
  Underline as UnderlineIcon,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  Heading1,
  Heading2,
  Heading3,
  Wand2,
  Undo2,
  Award,
  BarChart3,
  Layers,
  HelpCircle,
  CheckCircle,
  XCircle,
  ChevronDown,
  TrendingUp,
  Activity,
  Mic,
  MicOff,
  Image as ImageIcon,
  Sun,
  Moon,
  Download
,
  User,
  LogIn,
  LogOut,
  Mail,
  Lock,
  Key,
  Cloud,
  CreditCard,
  Crop,
  Maximize2,
  Network,
  Zap,
  Volume2,
  VolumeX,
  Eye,
  Copy,
  Pencil,
  Headphones,
  Share2,
  FileAudio,
  Settings,
  MoreHorizontal
} from 'lucide-react';

import LandingPage from './components/LandingPage.jsx';
import ConceptMapView from './components/ConceptMapView.jsx';
import BillingModal from './components/BillingModal.jsx';
import QuickTrueFalseWidget, { splitLessonAndTrueFalse } from './components/QuickTrueFalseWidget.jsx';
import OralExamModal from './components/OralExamModal.jsx';
import FlashcardsView from './components/FlashcardsView.jsx';
import PodcastPlayerModal from './components/PodcastPlayerModal.jsx';
import LectureRecorderModal from './components/LectureRecorderModal.jsx';
import ErrorBankModal from './components/ErrorBankModal.jsx';
import PomodoroStreakBar from './components/PomodoroStreakBar.jsx';
import GlossaryModal from './components/GlossaryModal.jsx';
import PublicShareView from './components/PublicShareView.jsx';
import { exportLessonToWord, exportFullCoursePDF } from './utils/exportUtils.js';
import { LEGAL_INFO } from './config/legalConfig.js';
import {
  SUPPORTED_LANGS,
  getCurrentLanguage,
  setCurrentLanguage,
  getSpeechLocale,
  t,
} from './utils/i18n.js';
import {
  callAiApi,
  streamAiApi,
  fetchUsageQuota,
  QuotaExceededError,
} from './utils/apiClient.js';
import {
  saveProjectDataIDB,
  getProjectDataIDB,
} from './utils/indexedDb.js';

import { 
  supabase, 
  isSupabaseConfigured, 
  signUpUser, 
  signInUser, 
  signOutUser, 
  resetUserPassword, 
  fetchProjectsFromCloud, 
  saveProjectToCloud, 
  uploadProjectImagesToCloud,
  deleteProjectFromCloud, 
  fetchChatsFromCloud, 
  saveChatToCloud, 
  deleteChatFromCloud,
  fetchUserProfile,
  getAccessToken,
  createSharedItem,
  fetchSharedItem,
  setSubscriptionActive,
  cancelUserSubscription,
  isValidUUID
} from './supabaseClient.js';

// Wrapper compatibilità IndexedDB dal modulo src/utils/indexedDb.js
async function saveProjectDataToDB(projectId, data) {
  return saveProjectDataIDB(projectId, data?.files || [], data?.lessonsContent || {});
}

async function getProjectDataFromDB(projectId) {
  return getProjectDataIDB(projectId);
}

// Helper: converte un oggetto immagine nativo di PDF.js (solo l'immagine pura, senza il testo della pagina!) in DataURL JPEG
function pdfImageObjToDataUrl(imgObj) {
  if (!imgObj || typeof document === 'undefined') return null;
  const w = imgObj.width || imgObj.bitmap?.width || 0;
  const h = imgObj.height || imgObj.bitmap?.height || 0;
  // Ignora icone/loghi minuscoli
  if (w < 120 || h < 90) return null;

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = w;
  srcCanvas.height = h;
  const srcCtx = srcCanvas.getContext('2d');

  if (imgObj.bitmap) {
    srcCtx.drawImage(imgObj.bitmap, 0, 0, w, h);
  } else if (imgObj.data) {
    const data = imgObj.data;
    const imgData = srcCtx.createImageData(w, h);
    const dest = imgData.data;
    const pixels = w * h;

    if (data.length === pixels * 4) {
      dest.set(data);
    } else if (data.length === pixels * 3) {
      for (let p = 0, s = 0, d = 0; p < pixels; p++, s += 3, d += 4) {
        dest[d] = data[s];
        dest[d + 1] = data[s + 1];
        dest[d + 2] = data[s + 2];
        dest[d + 3] = 255;
      }
    } else if (data.length === pixels) {
      for (let p = 0, d = 0; p < pixels; p++, d += 4) {
        const v = data[p];
        dest[d] = v;
        dest[d + 1] = v;
        dest[d + 2] = v;
        dest[d + 3] = 255;
      }
    } else {
      return null;
    }
    srcCtx.putImageData(imgData, 0, 0);
  } else {
    return null;
  }

  // Ridimensiona in modo pulito se larghissima (max 960px) mantenendo alta nitidezza
  const maxW = 960;
  if (w > maxW) {
    const scale = maxW / w;
    const outCanvas = document.createElement('canvas');
    outCanvas.width = maxW;
    outCanvas.height = Math.round(h * scale);
    const outCtx = outCanvas.getContext('2d');
    outCtx.fillStyle = '#ffffff';
    outCtx.fillRect(0, 0, outCanvas.width, outCanvas.height);
    outCtx.drawImage(srcCanvas, 0, 0, outCanvas.width, outCanvas.height);
    return outCanvas.toDataURL('image/jpeg', 0.88);
  }
  return srcCanvas.toDataURL('image/jpeg', 0.88);
}

function resolvePdfImageObject(page, imgName, timeoutMs = 1200) {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) { settled = true; resolve(null); }
    }, timeoutMs);

    const finish = (obj) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(obj || null);
      }
    };

    try {
      const store = imgName.startsWith('g_') && page.commonObjs ? page.commonObjs : page.objs;
      if (store?.has && store.has(imgName)) {
        finish(store.get(imgName));
        return;
      }
      if (store?.get) {
        store.get(imgName, (obj) => finish(obj));
      } else {
        finish(null);
      }
    } catch {
      finish(null);
    }
  });
}

// Estrazione testo + IMMAGINI PURE RITAGLIATE (senza testo/margini della pagina!) dai PDF nel browser
async function extractTextFromPdf(arrayBuffer) {
  if (typeof window === 'undefined' || !window.pdfjsLib) {
    throw new Error("Libreria PDF.js non pronta.");
  }
  const pdfjsLib = window.pdfjsLib;
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;
  let text = '';
  const extractedImages = [];
  const maxPages = Math.min(pdf.numPages, 150);
  const MAX_EXTRACTED_FIGURES = 24;
  const OPS = pdfjsLib.OPS || {};

  for (let i = 1; i <= maxPages; i++) {
    try {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const pageText = content.items.map(item => item.str).join(' ').replace(/\s+/g, ' ').trim();
      text += `\n[Pagina ${i}]: ` + pageText;

      // Estrae SOLO le singole immagini incorporate (bitmap reali) senza il resto della pagina
      if (extractedImages.length < MAX_EXTRACTED_FIGURES && typeof document !== 'undefined') {
        try {
          const opList = await page.getOperatorList();
          const hasAnyImgOp = opList?.fnArray?.some(
            (fn) => fn === OPS.paintImageXObject || fn === OPS.paintJpegXObject || fn === OPS.paintInlineImageXObject
          );
          if (hasAnyImgOp) {
            // Forza la decodifica degli oggetti immagine in page.objs tramite un render leggerissimo su canvas offscreen
            try {
              const tinyVp = page.getViewport({ scale: 0.2 });
              const tinyCanvas = document.createElement('canvas');
              tinyCanvas.width = Math.max(1, Math.round(tinyVp.width));
              tinyCanvas.height = Math.max(1, Math.round(tinyVp.height));
              await page.render({ canvasContext: tinyCanvas.getContext('2d'), viewport: tinyVp }).promise;
            } catch {
              // ignore tiny render errors
            }
          }

          const seenOnPage = new Set();
          const captionsOnPage = pageText.match(/Figura\s+\d+[^.]*\./gi) || [];
          let figIdxOnPage = 0;

          for (let k = 0; k < (opList?.fnArray?.length || 0); k++) {
            if (extractedImages.length >= MAX_EXTRACTED_FIGURES) break;
            const fn = opList.fnArray[k];
            const args = opList.argsArray[k];
            let imgObj = null;

            if (fn === OPS.paintImageXObject || fn === OPS.paintJpegXObject) {
              const imgName = args?.[0];
              if (!imgName || seenOnPage.has(imgName)) continue;
              seenOnPage.add(imgName);
              imgObj = await resolvePdfImageObject(page, imgName);
            } else if (fn === OPS.paintInlineImageXObject) {
              imgObj = args?.[0];
            }

            if (imgObj) {
              const dataUrl = pdfImageObjToDataUrl(imgObj);
              if (dataUrl) {
                figIdxOnPage++;
                const caption = captionsOnPage[figIdxOnPage - 1] || pageText.slice(0, 110).replace(/["\n\r]/g, ' ').trim();
                extractedImages.push({
                  id: `FIGURA_PDF_PAG_${i}_${figIdxOnPage}`,
                  name: caption ? `Pagina ${i} — ${caption}` : `Figura Pagina ${i} (#${figIdxOnPage})`,
                  dataUrl,
                  label: `Pagina ${i} · Fig. ${figIdxOnPage}`,
                  pageNumber: i,
                });
              }
            }
          }
        } catch (imgErr) {
          console.warn(`Estrazione immagini pure pagina ${i} saltata:`, imgErr);
        }
      }
    } catch (pageErr) {
      console.warn(`Errore lettura pagina ${i} del PDF:`, pageErr);
    }
  }
  return { text: text.trim(), pagesCount: pdf.numPages, images: extractedImages };
}

async function extractTextFromDocx(arrayBuffer) {
  if (typeof window === 'undefined' || !window.mammoth) {
    throw new Error("Libreria Word non pronta.");
  }
  const result = await window.mammoth.extractRawText({ arrayBuffer });
  const extractedImages = [];
  if (typeof window !== 'undefined' && window.JSZip) {
    try {
      const zip = await window.JSZip.loadAsync(arrayBuffer);
      const mediaFiles = [];
      zip.forEach((path, file) => {
        if (path.startsWith('word/media/') && !file.dir) mediaFiles.push({ path, file });
      });
      for (let idx = 0; idx < Math.min(mediaFiles.length, 15); idx++) {
        const mf = mediaFiles[idx];
        const ext = mf.path.split('.').pop().toLowerCase();
        if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
          const mime = ext === 'png' ? 'image/png' : (ext === 'webp' ? 'image/webp' : 'image/jpeg');
          const b64 = await mf.file.async('base64');
          extractedImages.push({
            id: `FIGURA_DOCX_${idx + 1}`,
            name: mf.path.split('/').pop(),
            dataUrl: `data:${mime};base64,${b64}`,
            label: `Figura Word ${idx + 1}`
          });
        }
      }
    } catch (err) {
      console.warn("DOCX image extract error:", err);
    }
  }
  return { text: result.value || '', pagesCount: 1, images: extractedImages };
}

async function extractTextFromPptx(arrayBuffer) {
  if (typeof window === 'undefined' || !window.JSZip) {
    throw new Error("Libreria PPTX non pronta.");
  }
  const zip = await window.JSZip.loadAsync(arrayBuffer);
  let text = '';
  const slideFiles = [];
  const mediaFiles = [];
  zip.forEach((path, file) => {
    if (path.startsWith('ppt/slides/slide') && path.endsWith('.xml')) {
      slideFiles.push({ path, file });
    } else if (path.startsWith('ppt/media/') && !file.dir) {
      mediaFiles.push({ path, file });
    }
  });
  slideFiles.sort((a, b) => {
    const nA = parseInt(a.path.match(/\d+/) || '0');
    const nB = parseInt(b.path.match(/\d+/) || '0');
    return nA - nB;
  });
  for (let i = 0; i < slideFiles.length; i++) {
    const xml = await slideFiles[i].file.async('text');
    const matches = xml.match(/<a:t[^>]*>(.*?)<\/a:t>/g) || [];
    const slideText = matches.map(m => m.replace(/<[^>]+>/g, '')).join(' ');
    text += `\n[Slide ${i + 1}]: ${slideText}`;
  }

  const extractedImages = [];
  for (let idx = 0; idx < Math.min(mediaFiles.length, 20); idx++) {
    const mf = mediaFiles[idx];
    const ext = mf.path.split('.').pop().toLowerCase();
    if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
      try {
        const mime = ext === 'png' ? 'image/png' : (ext === 'webp' ? 'image/webp' : 'image/jpeg');
        const b64 = await mf.file.async('base64');
        extractedImages.push({
          id: `FIGURA_PPTX_${idx + 1}`,
          name: mf.path.split('/').pop(),
          dataUrl: `data:${mime};base64,${b64}`,
          label: `Figura dalle slide (${mf.path.split('/').pop()})`
        });
      } catch (err) {
        console.warn("PPTX image extract error:", err);
      }
    }
  }

  return { text: text.trim(), pagesCount: slideFiles.length, images: extractedImages };
}

// RENDERING AUTOMATICO MARKDOWN + LATEX KATEX + TABELLE + CALLOUT + FIGURE
function renderMarkdownAndLatexToHtml(md, imagesMap = {}) {
  if (!md) return '';

  // 1. Display Math $$ ... $$
  let html = md.replace(/\$\$([\s\S]*?)\$\$/g, (m, expr) => {
    try {
      if (typeof window !== 'undefined' && window.katex) {
        return '<div class="katex-display" contenteditable="false">' + window.katex.renderToString(expr.trim(), { displayMode: true, throwOnError: false }) + '</div>';
      }
    } catch (e) {
      console.warn("KaTeX display error:", e);
    }
    return '<div class="katex-display" contenteditable="false">' + expr + '</div>';
  });

  // 2. Inline Math $ ... $
  html = html.replace(/\$([^\$\n]+?)\$/g, (m, expr) => {
    try {
      if (typeof window !== 'undefined' && window.katex) {
        return '<span class="katex-inline" contenteditable="false">' + window.katex.renderToString(expr.trim(), { displayMode: false, throwOnError: false }) + '</span>';
      }
    } catch (e) {
      console.warn("KaTeX inline error:", e);
    }
    return '<span class="katex-inline" contenteditable="false">' + expr + '</span>';
  });

  let lines = html.split('\n');
  let output = [];
  let inList = null; // 'ul' | 'ol' | null
  let tableRows = [];
  let inTable = false;

  function flushTable() {
    if (!tableRows.length) return;
    let startIdx = 1;
    let headers = tableRows[0].split('|').slice(1, -1).map(c => c.trim());
    if (tableRows[1] && /^[|\s\-:]+$/.test(tableRows[1].replace(/\|/g, '').trim() || tableRows[1])) {
      startIdx = 2;
    }
    const formatCell = (txt) => txt.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/\*(.*?)\*/g, '<em>$1</em>');
    let ths = headers.map(h => '<th class="py-3 px-4 text-left font-bold text-xs uppercase tracking-wider">' + formatCell(h) + '</th>').join('');
    let trs = [];
    for (let j = startIdx; j < tableRows.length; j++) {
      let cells = tableRows[j].split('|').slice(1, -1).map(c => c.trim());
      if (cells.length === 0 || !cells.some(Boolean)) continue;
      let tds = cells.map(c => '<td class="py-2.5 px-4 text-xs align-top">' + formatCell(c) + '</td>').join('');
      trs.push('<tr class="border-b border-slate-200 dark:border-slate-800 transition">' + tds + '</tr>');
    }
    output.push('<div class="academic-table-container my-6 overflow-x-auto" contenteditable="false"><table class="academic-table w-full border-collapse rounded-2xl overflow-hidden border border-slate-300 dark:border-slate-700 shadow-sm"><thead><tr class="bg-slate-900 text-white dark:bg-slate-800 border-b border-slate-700">' + ths + '</tr></thead><tbody class="divide-y divide-slate-200 dark:divide-slate-800">' + trs.join('') + '</tbody></table></div>');
    tableRows = [];
    inTable = false;
  }

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    let trimmed = line.trim();

    // Table detection: line starts and ends with |
    if (trimmed.startsWith('|') && trimmed.endsWith('|') && trimmed.length > 2) {
      if (inList) { output.push(inList === 'ul' ? '</ul>' : '</ol>'); inList = null; }
      inTable = true;
      tableRows.push(trimmed);
      continue;
    } else if (inTable) {
      flushTable();
    }

    // Empty line: non chiudere <ol> se la prossima riga non vuota continua l'elenco numerato
    if (!trimmed) {
      if (inList === 'ol') {
        let nextLine = '';
        for (let k = i + 1; k < lines.length; k++) {
          if (lines[k].trim()) { nextLine = lines[k].trim(); break; }
        }
        if (/^\d+\.\s+/.test(nextLine)) {
          continue;
        }
      }
      if (inList) { output.push(inList === 'ul' ? '</ul>' : '</ol>'); inList = null; }
      continue;
    }

    // Headings
    if (trimmed.startsWith('#### ')) {
      if (inList) { output.push(inList === 'ul' ? '</ul>' : '</ol>'); inList = null; }
      output.push('<h4 style="font-weight:700;margin-top:0.9rem;margin-bottom:0.35rem;font-size:0.98rem;">' + trimmed.slice(5).trim() + '</h4>');
      continue;
    }
    if (trimmed.startsWith('### ')) {
      if (inList) { output.push(inList === 'ul' ? '</ul>' : '</ol>'); inList = null; }
      output.push('<h3>' + trimmed.slice(4).trim() + '</h3>');
      continue;
    }
    if (trimmed.startsWith('## ')) {
      if (inList) { output.push(inList === 'ul' ? '</ul>' : '</ol>'); inList = null; }
      output.push('<h2>' + trimmed.slice(3).trim() + '</h2>');
      continue;
    }
    if (trimmed.startsWith('# ')) {
      if (inList) { output.push(inList === 'ul' ? '</ul>' : '</ol>'); inList = null; }
      output.push('<h1>' + trimmed.slice(2).trim() + '</h1>');
      continue;
    }

    // Callout Box (> ...)
    if (trimmed.startsWith('>')) {
      if (inList) { output.push(inList === 'ul' ? '</ul>' : '</ol>'); inList = null; }
      let content = trimmed.replace(/^>+\s*/, '');
      let cls = 'callout-default';
      if (/Regola Terapeutica|Terapia|Farmaco/i.test(content)) cls = 'callout-therapy';
      else if (/Criteri ESC|Criteri|Linee Guida|Score/i.test(content)) cls = 'callout-criteria';
      else if (/Attenzione|Controindicat|Pericolo/i.test(content)) cls = 'callout-warning';

      content = content.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
      output.push('<div class="callout-box ' + cls + '">' + content + '</div>');
      continue;
    }

    // Markdown Image (![alt](src))
    let imgMatch = trimmed.match(/!\[(.*?)\]\((.*?)\)/);
    if (imgMatch) {
      if (inList) { output.push(inList === 'ul' ? '</ul>' : '</ol>'); inList = null; }
      let alt = (imgMatch[1] || 'Illustrazione').trim();
      let rawSrc = (imgMatch[2] || '').trim().replace(/^[`"'\s]+|[`"'\s]+$/g, '');
      let realSrc = imagesMap[rawSrc] || imagesMap[rawSrc.toUpperCase()] || rawSrc;

      let isActualUrl = realSrc.startsWith('http') || realSrc.startsWith('data:');
      if (isActualUrl) {
        output.push('<div class="lesson-image-wrapper text-center my-6" contenteditable="false"><div class="inline-block relative group" style="width:72%;max-width:680px;"><img src="' + realSrc + '" alt="' + alt + '" class="lesson-img rounded-2xl shadow-lg border border-slate-200 dark:border-slate-700 w-full object-contain cursor-pointer transition hover:shadow-xl" /></div><p class="text-xs text-slate-500 dark:text-slate-400 italic mt-2.5 text-center font-medium"><strong>Figura:</strong> ' + alt + '</p></div>');
      } else {
        // Schema didattico elegante se l'immagine non ha un file collegato
        output.push('<div class="lesson-image-wrapper text-center my-6" contenteditable="false"><div class="inline-block p-5 rounded-2xl bg-blue-50/60 dark:bg-geminiDarkSecondary border border-blue-200 dark:border-blue-500/30 text-center shadow-sm" style="width:72%;max-width:680px;"><div class="w-10 h-10 mx-auto rounded-xl bg-blue-600/20 text-blue-500 flex items-center justify-center mb-2 font-bold">📊</div><div class="text-xs font-bold text-slate-800 dark:text-gray-100">' + alt + '</div><div class="text-[11px] text-slate-500 dark:text-gray-400 mt-1">Schema didattico di riferimento</div></div><p class="text-xs text-slate-500 dark:text-slate-400 italic mt-2 text-center font-medium"><strong>Figura:</strong> ' + alt + '</p></div>');
      }
      continue;
    }

    // Unordered List (- ...)
    if (trimmed.startsWith('- ') || trimmed.startsWith('• ') || trimmed.startsWith('* ')) {
      if (inList !== 'ul') {
        if (inList) output.push('</ol>');
        output.push('<ul>');
        inList = 'ul';
      }
      let item = trimmed.replace(/^[-•*]\s+/, '');
      item = item.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/\*(.*?)\*/g, '<em>$1</em>');
      output.push('<li>' + item + '</li>');
      continue;
    }

    // Ordered List (1. ...)
    let numMatch = trimmed.match(/^(\d+)\.\s+(.*)/);
    if (numMatch) {
      if (inList !== 'ol') {
        if (inList) output.push('</ul>');
        output.push('<ol>');
        inList = 'ol';
      }
      let item = numMatch[2].replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/\*(.*?)\*/g, '<em>$1</em>');
      output.push('<li>' + item + '</li>');
      continue;
    }

    // Regular paragraph
    if (inList) { output.push(inList === 'ul' ? '</ul>' : '</ol>'); inList = null; }
    let pContent = trimmed.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/\*(.*?)\*/g, '<em>$1</em>');
    output.push('<p>' + pContent + '</p>');
  }

  if (inTable) flushTable();
  if (inList) output.push(inList === 'ul' ? '</ul>' : '</ol>');

  const rawHtml = output.join('\n');
  // Sanitizzazione difensiva contro XSS (rimuove script, iframe, event handler inline e javascript: URL)
  return rawHtml
    .replace(/<(script|iframe|object|embed|form)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|iframe|object|embed)\b[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1=$2#$2');
}

// Error Boundary
class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  componentDidCatch(error, errorInfo) {
    console.error("ErrorBoundary:", error, errorInfo);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-screen w-screen items-center justify-center bg-geminiDark text-gray-200 p-6 text-center">
          <div className="bg-geminiDarkSecondary border border-red-500/30 p-8 rounded-3xl max-w-md space-y-4 shadow-2xl">
            <AlertTriangle size={36} className="text-red-400 mx-auto" />
            <h2 className="text-lg font-bold text-gray-100">Si è verificato un problema</h2>
            <p className="text-xs text-gray-400">
              I tuoi dati sono al sicuro. Clicca qui sotto per ricaricare l'app.
            </p>
            {this.state.error && (
              <div className="p-3 bg-red-950/50 border border-red-500/30 rounded-2xl text-left text-[11px] text-red-300 font-mono overflow-auto max-h-36">
                {this.state.error.message || String(this.state.error)}
              </div>
            )}
            <button 
              onClick={() => {
                this.setState({ hasError: false });
                window.location.reload();
              }}
              className="px-6 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-full text-xs font-bold transition shadow-lg shadow-blue-600/30"
            >
              Ricarica applicazione
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}


// Componente Logo Ufficiale MinervaAI
function AppLogo({ className = "w-8 h-8", imgClassName = "w-full h-full object-contain" }) {
  return (
    <div className={`${className} flex items-center justify-center shrink-0 select-none overflow-hidden`}>
      <img 
        src={logoImg} 
        alt="Mnemora Logo" 
        className={imgClassName} 
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainAppContent />
    </ErrorBoundary>
  );
}

function MainAppContent() {
  const [currentView, setCurrentView] = useState('chat');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [sidebarTab, setSidebarTab] = useState('projects');
  const [homeTab, setHomeTab] = useState('projects'); // 'chats' | 'projects'

  // Chat Homepage (Supportata solo per utente autenticato)
  const [conversations, setConversations] = useState([]);
  const [currentChatId, setCurrentChatId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [inputPrompt, setInputPrompt] = useState('');
  const [attachedFiles, setAttachedFiles] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isDraggingOverChat, setIsDraggingOverChat] = useState(false);

  // DETTATURA VOCALE CON OPENAI WHISPER
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [isTranscribingAudio, setIsTranscribingAudio] = useState(false);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);

  // Progetti salvati (Cloud Supabase)
  const [savedProjects, setSavedProjects] = useState([]);
  const [activeProject, setActiveProject] = useState(null);
  const [selectedDayNumber, setSelectedDayNumber] = useState(1);
  const [selectedTopicId, setSelectedTopicId] = useState(null);
  const [isGeneratingLesson, setIsGeneratingLesson] = useState(false);
  const [lessonGenStatus, setLessonGenStatus] = useState({ stage: 0, text: '' });
  const [isExportingPDF, setIsExportingPDF] = useState(false);

  // POPUP FLUTTUANTE SU SELEZIONE TESTO
  const [floatingPopup, setFloatingPopup] = useState(null);
  const [isRewriting, setIsRewriting] = useState(false);

  // GESTIONE SELEZIONE E RIDIMENSIONAMENTO TRASCINABILE IMMAGINI
  const [selectedImageEl, setSelectedImageEl] = useState(null);
  const [imageBoxRect, setImageBoxRect] = useState(null); // { left, top, width, height }
  const [imageToolPos, setImageToolPos] = useState(null);
  const resizingStateRef = useRef(null); // { handle, startX, startY, startW, startH }

  // CHATBOT LEZIONE CON MODIFICA DIRETTA
  const [lessonChatMessages, setLessonChatMessages] = useState([]);
  const [lessonChatInput, setLessonChatInput] = useState('');
  const [isLessonChatLoading, setIsLessonChatLoading] = useState(false);
  const [lessonMenuOpen, setLessonMenuOpen] = useState(null); // 'audio' | 'more' | null
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title = "Mnemora";
    }
  }, []);

  // STATO LINGUA AUTOMATICA DA SISTEMA (IT, EN, ES, DE, FR)
  const [lang, setLang] = useState(() => getCurrentLanguage());
  const tr = (key, vars) => t(lang, key, vars);
  const handleChangeLang = (nextLang) => {
    const normalized = setCurrentLanguage(nextLang);
    setLang(normalized);
  };
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  // STATO TEMA GIORNO / NOTTE (DEFAULT: SEGUE IL SISTEMA OPERATIVO IN TEMPO REALE)
  const [theme, setTheme] = useState(() => {
    try {
      const manual = localStorage.getItem('minerva_theme_manual');
      const saved = localStorage.getItem('minerva_theme');
      if (manual && (saved === 'light' || saved === 'dark')) return saved;
      if (typeof window !== 'undefined' && window.matchMedia) {
        return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      }
    } catch {}
    return 'dark';
  });

  // Sincronizzazione immediata su DOM (html e body)
  useEffect(() => {
    try {
      if (typeof document !== 'undefined') {
        document.documentElement.classList.remove('dark', 'light');
        document.documentElement.classList.add(theme);
        document.documentElement.style.colorScheme = theme;
        if (document.body) {
          document.body.classList.remove('dark', 'light');
          document.body.classList.add(theme);
          document.body.style.backgroundColor = theme === 'light' ? '#fdf7f9' : '#120a10';
          document.body.style.color = theme === 'light' ? '#0f172a' : '#f3e8ee';
        }
      }
    } catch (err) {
      console.warn('Theme update error:', err);
    }
  }, [theme]);

  // Ascolto in tempo reale dei cambiamenti del tema del dispositivo (es. macOS/iOS/Windows Night Mode)
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
    
    const handleSystemThemeChange = (e) => {
      const manual = localStorage.getItem('minerva_theme_manual');
      if (!manual) {
        setTheme(e.matches ? 'dark' : 'light');
      }
    };

    try {
      if (darkQuery.addEventListener) {
        darkQuery.addEventListener('change', handleSystemThemeChange);
        return () => darkQuery.removeEventListener('change', handleSystemThemeChange);
      } else if (darkQuery.addListener) {
        darkQuery.addListener(handleSystemThemeChange);
        return () => darkQuery.removeListener(handleSystemThemeChange);
      }
    } catch (e) {
      console.warn('Media query listener error:', e);
    }
  }, []);

  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    try {
      localStorage.setItem('minerva_theme', nextTheme);
      localStorage.setItem('minerva_theme_manual', 'true');
    } catch {}
  };

  // DETTATURA VOCALE PER CHAT DELLA LEZIONE
  const [isRecordingLessonAudio, setIsRecordingLessonAudio] = useState(false);
  const [isTranscribingLessonAudio, setIsTranscribingLessonAudio] = useState(false);
  const lessonMediaRecorderRef = useRef(null);
  const lessonAudioChunksRef = useRef([]);
  const [previousLessonBackup, setPreviousLessonBackup] = useState(null);

  // Toolbar stato
  const [selectedFontSize, setSelectedFontSize] = useState('15');
  const [selectedFontFamily, setSelectedFontFamily] = useState('sans-serif');

  // MODULO VERIFICA COMPETENZE (STATI)
  const [isQuizModalOpen, setIsQuizModalOpen] = useState(false);
  const [quizStep, setQuizStep] = useState(1);
  const [selectedTopicsForQuiz, setSelectedTopicsForQuiz] = useState([]);
  const [quizQuestionTypes, setQuizQuestionTypes] = useState(['scelta_multipla', 'completamento', 'accoppiamento', 'aperta']);
  const [quizNumQuestions, setQuizNumQuestions] = useState(10);
  const [quizDifficulty, setQuizDifficulty] = useState('automatico');
  const [quizFeedbackMode, setQuizFeedbackMode] = useState('immediato');
  const [quizQuestions, setQuizQuestions] = useState([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [userAnswers, setUserAnswers] = useState({});
  const [matchingSelections, setMatchingSelections] = useState({});
  const [immediateEvaluations, setImmediateEvaluations] = useState({});
  const [isEvaluatingOpen, setIsEvaluatingOpen] = useState(false);
  const [isSingleLessonQuiz, setIsSingleLessonQuiz] = useState(false);

  // Wizard State
  // STATO AUTENTICAZIONE, FREEMIUM, BILLING E CLOUD SYNC SUPABASE
  const [user, setUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [showAuthScreen, setShowAuthScreen] = useState(false);
  const [isBillingModalOpen, setIsBillingModalOpen] = useState(false);
  const [billingReason, setBillingReason] = useState('');
  const [usageInfo, setUsageInfo] = useState(null);
  const [lessonStudyTab, setLessonStudyTab] = useState('compendio'); // 'compendio' | 'mappa' | 'flashcards'
  const [isOralExamOpen, setIsOralExamOpen] = useState(false);
  const [isPodcastOpen, setIsPodcastOpen] = useState(false);
  const [isLectureRecorderOpen, setIsLectureRecorderOpen] = useState(false);
  const [isErrorBankOpen, setIsErrorBankOpen] = useState(false);
  const [isGlossaryOpen, setIsGlossaryOpen] = useState(false);
  const [shareToast, setShareToast] = useState('');
  const [publicSharedItem, setPublicSharedItem] = useState(null);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isDeleteAccountModalOpen, setIsDeleteAccountModalOpen] = useState(false);
  const [deleteAccountConfirm, setDeleteAccountConfirm] = useState('');
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [deleteAccountError, setDeleteAccountError] = useState('');

  // Caricamento link pubblico condiviso (?share=...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const shareId = params.get('share');
    if (!shareId) return;
    fetchSharedItem(shareId).then((item) => {
      if (item) setPublicSharedItem(item);
    });
  }, []);

  // Quando si cambia lezione o giorno, torna sempre al Compendio della nuova lezione
  useEffect(() => {
    setLessonStudyTab('compendio');
  }, [selectedTopicId, selectedDayNumber, activeProject?.id]);
  const [readingComfortMode, setReadingComfortMode] = useState(false);
  const [isSpeakingLesson, setIsSpeakingLesson] = useState(false);
  const [speechRate, setSpeechRate] = useState(1);
  const [isTutorDrawerOpen, setIsTutorDrawerOpen] = useState(false);
  const [showEditorToolbar, setShowEditorToolbar] = useState(false);
  const [expandedSections, setExpandedSections] = useState({});
  const [editingMsgIdx, setEditingMsgIdx] = useState(null);
  const [editingMsgText, setEditingMsgText] = useState('');
  const [copiedMsgIdx, setCopiedMsgIdx] = useState(null);
  const [isCheckingPayment, setIsCheckingPayment] = useState(false);
  const [isSubManageModalOpen, setIsSubManageModalOpen] = useState(false);
  const [isCropModalOpen, setIsCropModalOpen] = useState(false);
  const [cropImageSrc, setCropImageSrc] = useState('');
  const [cropInset, setCropInset] = useState({ top: 0, bottom: 0, left: 0, right: 0 });
  const [isPaywallModalOpen, setIsPaywallModalOpen] = useState(false);
  const [isSecretUnlockOpen, setIsSecretUnlockOpen] = useState(false);
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [legalModalTab, setLegalModalTab] = useState('terms'); // 'terms' | 'privacy'
  const [hasAcceptedTos, setHasAcceptedTos] = useState(true);
  const [tosChecked, setTosChecked] = useState(false);
  const [recessoChecked, setRecessoChecked] = useState(false);
  const [signupTosAccepted, setSignupTosAccepted] = useState(false);
  const [secretCodeInput, setSecretCodeInput] = useState('');
  const [secretCodeError, setSecretCodeError] = useState('');
  const [secretCodeSuccess, setSecretCodeSuccess] = useState('');
  const [localUnlocked, setLocalUnlocked] = useState(false);
  const [freeQuestionCount, setFreeQuestionCount] = useState(0);
  const [isCancelingSub, setIsCancelingSub] = useState(false);
  const [isAuthInitializing, setIsAuthInitializing] = useState(true);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'signup' | 'reset'
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authFullName, setAuthFullName] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSuccess, setAuthSuccess] = useState('');
  const [isAuthSubmitting, setIsAuthSubmitting] = useState(false);
  const [isCloudSyncing, setIsCloudSyncing] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);

  const [wizardStep, setWizardStep] = useState(1);
  const [examDate, setExamDate] = useState('');
  const [prepLevel, setPrepLevel] = useState(80);
  const [examDescription, setExamDescription] = useState('');
  const [examType, setExamType] = useState('orale');
  const [languageStyle, setLanguageStyle] = useState('automatico');
  const [sourceType, setSourceType] = useState('my_materials');
  const [wizardUploadedFiles, setWizardUploadedFiles] = useState([]);
  const [extractingCount, setExtractingCount] = useState(0);
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [loadingStatusText, setLoadingStatusText] = useState('Inizializzazione...');

  const fileInputRef = useRef(null);
  const imageUploadInputRef = useRef(null);
  const wizardFileInputRef = useRef(null);
  const messagesEndRef = useRef(null);
  const lessonChatEndRef = useRef(null);
  const textareaRef = useRef(null);
  const wysiwygEditorRef = useRef(null);
  const lastLoadedTopicIdRef = useRef(null);

  // Sincronizzazione Sessione Utente Supabase
  useEffect(() => {
    if (!supabase) {
      setIsAuthInitializing(false);
      return;
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        setUser(session.user);
        setShowAuthScreen(false);
        loadCloudData(session.user.id);
      } else {
        setUser(null);
      }
      setIsAuthInitializing(false);
    }).catch(err => {
      console.warn('Supabase getSession error:', err);
      setIsAuthInitializing(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setUser(session.user);
        setShowAuthScreen(false);
        loadCloudData(session.user.id);
      } else {
        setUser(null);
        setUserProfile(null);
        setUsageInfo(null);
        setSavedProjects([]);
        setConversations([]);
        setActiveProject(null);
        setCurrentChatId(null);
        setMessages([]);
      }
    });

    return () => {
      subscription?.unsubscribe();
    };
  }, []);

  const refreshUsageQuota = async () => {
    try {
      const info = await fetchUsageQuota();
      setUsageInfo(info);
    } catch (err) {
      console.warn('Impossibile leggere quote mensili:', err.message);
    }
  };

  const openBillingWithReason = (message = '') => {
    setBillingReason(message);
    setIsBillingModalOpen(true);
    refreshUsageQuota();
  };

  const loadCloudData = async (userId, userObj = null) => {
    if (!userId) return;
    setIsCloudSyncing(true);
    try {
      const email = userObj?.email || user?.email || '';
      const fullName = userObj?.user_metadata?.full_name || user?.user_metadata?.full_name || '';
      const profile = await fetchUserProfile(userId, email, fullName);
      setUserProfile(profile);

      // Modello Freemium: anche gli utenti Free sincronizzano progetti e conversazioni nel cloud
      const cloudProjects = await fetchProjectsFromCloud(userId);
      setSavedProjects(cloudProjects || []);
      const cloudChats = await fetchChatsFromCloud(userId);
      setConversations(cloudChats || []);

      refreshUsageQuota();
    } catch (err) {
      console.warn('Errore sync dati cloud:', err);
    } finally {
      setIsCloudSyncing(false);
    }
  };

  // Pulizia parametri URL di ritorno da checkout (verifica abbonamento demandata al backend/webhook)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('payment') === 'success' || params.get('session_id')) {
        if (user?.id && isValidUUID(user.id)) {
          fetchUserProfile(user.id).then(p => {
            if (p) setUserProfile(p);
          });
        }
        const cleanUrl = window.location.pathname;
        window.history.replaceState({}, document.title, cleanUrl);
      }
    } catch (e) {
      console.warn('Payment return url cleanup:', e);
    }
  }, [user?.id]);

  const handleAuthSubmit = async (e) => {
    if (e) e.preventDefault();
    setAuthError('');
    setAuthSuccess('');
    setIsAuthSubmitting(true);
    try {
      if (authMode === 'login') {
        const res = await signInUser(authEmail, authPassword);
        const loggedUser = res?.user || res?.session?.user;
        if (loggedUser) {
          setUser(loggedUser);
          await loadCloudData(loggedUser.id);
        }
        setAuthPassword('');
      } else if (authMode === 'signup') {
        if (!signupTosAccepted) {
          setAuthError('Devi accettare i Termini di Servizio e la Privacy Policy per registrarti.');
          setIsAuthSubmitting(false);
          return;
        }
        const res = await signUpUser(authEmail, authPassword, authFullName);
        const signedUser = res?.user || res?.session?.user;
        if (signedUser && res?.session) {
          setUser(signedUser);
          await loadCloudData(signedUser.id);
        } else {
          setAuthSuccess("Registrazione completata con successo! Se richiesto, controlla la tua email per confermare l'account o accedi subito con le tue credenziali.");
          setTimeout(() => {
            setAuthMode('login');
            setAuthSuccess('');
          }, 3500);
        }
      } else if (authMode === 'reset') {
        await resetUserPassword(authEmail);
        setAuthSuccess("Ti abbiamo inviato un'email con il link per reimpostare la tua password.");
      }
    } catch (err) {
      console.error('Auth error:', err);
      setAuthError(err.message || "Si è verificato un errore durante l'operazione.");
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  const handleCancelSubscription = async () => {
    if (!user?.id) return;
    const confirmCancel = window.confirm("Sei sicuro di voler disdire il tuo abbonamento Mnemora Premium? Perderai l'accesso a tutte le funzionalità alla scadenza.");
    if (!confirmCancel) return;

    setIsCancelingSub(true);
    try {
      const ok = await cancelUserSubscription(user.id);
      if (ok) {
        const p = await fetchUserProfile(user.id);
        setUserProfile(p);
        setIsSubManageModalOpen(false);
        setIsProfileMenuOpen(false);
        alert("Il tuo abbonamento è stato disdetto.");
      } else {
        alert("Si è verificato un errore durante la disdetta. Riprova più tardi.");
      }
    } catch (err) {
      console.error("Errore disdetta:", err);
    } finally {
      setIsCancelingSub(false);
    }
  };

  const handleSignOut = async () => {
    setIsProfileMenuOpen(false);
    try {
      await signOutUser();
      setUser(null);
      setSavedProjects([]);
      setConversations([]);
      setActiveProject(null);
      setCurrentChatId(null);
      setMessages([]);
      setCurrentView('chat');
    } catch (err) {
      console.warn('Logout error:', err);
    }
  };

  // Storage sync
  useEffect(() => {
    try {
      localStorage.setItem('study_ai_chats', JSON.stringify(conversations));
    } catch (e) {
      console.warn("Quota chat", e);
    }
  }, [conversations]);

  useEffect(() => {
    try {
      const sanitized = (savedProjects || []).map(p => ({
        ...p,
        files: (p.files || []).map(f => ({
          id: f.id,
          name: f.name,
          size: f.size,
          mimeType: f.mimeType,
          wordsCount: f.wordsCount || 0,
          pagesCount: f.pagesCount || 1,
          status: f.status || 'ready'
        }))
      }));
      localStorage.setItem('study_ai_projects', JSON.stringify(sanitized));
    } catch (e) {
      console.warn("Quota projects", e);
    }
  }, [savedProjects]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  useEffect(() => {
    lessonChatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [lessonChatMessages, isLessonChatLoading]);

  const currentDayData = activeProject?.schedule?.find(d => d.dayNumber === selectedDayNumber) || activeProject?.schedule?.[0];
  const currentSelectedTopic = currentDayData?.topics?.find(t => t.id === selectedTopicId) || currentDayData?.topics?.[0];

  // Costruisce la mappa ID -> dataUrl di tutte le immagini estratte dai file del progetto
  const buildImagesMapFromFiles = (filesList = []) => {
    const map = {};
    (filesList || []).forEach(f => {
      (f.images || []).forEach(img => {
        if (img?.dataUrl) {
          if (img.id) {
            map[img.id] = img.dataUrl;
            map[String(img.id).toUpperCase()] = img.dataUrl;
          }
          if (img.name) map[img.name] = img.dataUrl;
          if (img.label) map[img.label] = img.dataUrl;
        }
      });
    });
    return map;
  };

  // Inizializza il contenuto dell'editor WYSIWYG (caricando anche le immagini reali da IndexedDB)
  useEffect(() => {
    if (currentView === 'day_detail' && currentSelectedTopic && wysiwygEditorRef.current) {
      const currentId = currentSelectedTopic.id;
      if (lastLoadedTopicIdRef.current !== currentId || !wysiwygEditorRef.current.innerHTML.trim()) {
        lastLoadedTopicIdRef.current = currentId;
        const loadAndRender = async () => {
          let filesForImgs = activeProject?.files || [];
          if (activeProject?.id) {
            const dbData = await getProjectDataFromDB(activeProject.id);
            if (dbData?.files?.length) filesForImgs = dbData.files;
          }
          const imgMap = buildImagesMapFromFiles(filesForImgs);
          const { cleanLesson } = splitLessonAndTrueFalse(currentSelectedTopic.lesson || '');
          const html = renderMarkdownAndLatexToHtml(cleanLesson, imgMap);
          if (wysiwygEditorRef.current) {
            wysiwygEditorRef.current.innerHTML = html;
          }
          setSelectedImageEl(null);
          setImageBoxRect(null);
        };
        loadAndRender();
      }
    }
  }, [currentView, currentSelectedTopic?.id, currentSelectedTopic?.lesson, activeProject?.id]);

  // Aggiorna posizione rettangolo di selezione immagine
  const updateImageBoxPosition = (img) => {
    if (!img) {
      setImageBoxRect(null);
      setImageToolPos(null);
      return;
    }
    const rect = img.getBoundingClientRect();
    setImageBoxRect({
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
    });
    setImageToolPos({
      x: Math.max(10, rect.left + rect.width / 2),
      y: Math.max(50, rect.top - 12)
    });
  };

  // Listener per selezione immagini nell'editor
  useEffect(() => {
    const handleEditorClick = (e) => {
      if (currentView !== 'day_detail') return;

      if (e.target && e.target.tagName === 'IMG') {
        const img = e.target;
        setSelectedImageEl(img);
        updateImageBoxPosition(img);
      } else if (!e.target.closest('#image-editing-toolbar') && !e.target.closest('#image-resize-overlay')) {
        setSelectedImageEl(null);
        setImageBoxRect(null);
        setImageToolPos(null);
      }
    };

    const handleScrollOrResize = () => {
      if (selectedImageEl) updateImageBoxPosition(selectedImageEl);
    };

    document.addEventListener('click', handleEditorClick);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);

    return () => {
      document.removeEventListener('click', handleEditorClick);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [currentView, selectedImageEl]);

  // GESTIONE TRASCINAMENTO MANIGLIE DI RIDIMENSIONAMENTO IMMAGINE (CORNER & EDGE HANDLES)
  const handleResizeHandleMouseDown = (e, handleType) => {
    e.preventDefault();
    e.stopPropagation();

    if (!selectedImageEl) return;
    const rect = selectedImageEl.getBoundingClientRect();

    resizingStateRef.current = {
      handle: handleType,
      startX: e.clientX,
      startY: e.clientY,
      startWidth: rect.width,
      startHeight: rect.height,
      aspectRatio: rect.width / rect.height
    };

    const handleMouseMove = (moveEvent) => {
      if (!resizingStateRef.current || !selectedImageEl) return;
      const { handle, startX, startY, startWidth, startHeight, aspectRatio } = resizingStateRef.current;
      
      const deltaX = moveEvent.clientX - startX;
      const deltaY = moveEvent.clientY - startY;

      let newWidth = startWidth;

      if (handle === 'se' || handle === 'e') {
        newWidth = Math.max(80, startWidth + deltaX);
      } else if (handle === 'sw' || handle === 'w') {
        newWidth = Math.max(80, startWidth - deltaX);
      } else if (handle === 'ne') {
        newWidth = Math.max(80, startWidth + deltaX);
      } else if (handle === 'nw') {
        newWidth = Math.max(80, startWidth - deltaX);
      } else if (handle === 's') {
        newWidth = Math.max(80, (startHeight + deltaY) * aspectRatio);
      } else if (handle === 'n') {
        newWidth = Math.max(80, (startHeight - deltaY) * aspectRatio);
      }

      selectedImageEl.style.width = `${Math.round(newWidth)}px`;
      selectedImageEl.style.height = 'auto';
      updateImageBoxPosition(selectedImageEl);
    };

    const handleMouseUp = () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      resizingStateRef.current = null;
      handleEditorInput();
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  // Rilevamento selezione testo per popup fluttuante
  useEffect(() => {
    const handleSelection = () => {
      if (currentView !== 'day_detail') return;

      const selection = window.getSelection();
      if (!selection || selection.isCollapsed || !selection.rangeCount) {
        setFloatingPopup(null);
        return;
      }

      const text = selection.toString().trim();
      if (text.length < 3) {
        setFloatingPopup(null);
        return;
      }

      const editorEl = wysiwygEditorRef.current;
      if (!editorEl || !editorEl.contains(selection.anchorNode)) {
        setFloatingPopup(null);
        return;
      }

      try {
        const range = selection.getRangeAt(0);
        const rect = range.getBoundingClientRect();

        if (rect && rect.width > 0) {
          setFloatingPopup({
            x: Math.max(20, Math.min(window.innerWidth - 180, rect.left + rect.width / 2)),
            y: Math.max(60, rect.top - 12),
            text: text,
            range: range.cloneRange()
          });
        }
      } catch (err) {
        console.warn("Selection rect error:", err);
      }
    };

    const handleMouseDown = (e) => {
      if (e.target.closest('#floating-selection-popup') || e.target.closest('#image-editing-toolbar') || e.target.closest('#image-resize-overlay')) return;
      setTimeout(handleSelection, 120);
    };

    document.addEventListener('mouseup', handleSelection);
    document.addEventListener('mousedown', handleMouseDown);
    return () => {
      document.removeEventListener('mouseup', handleSelection);
      document.removeEventListener('mousedown', handleMouseDown);
    };
  }, [currentView]);

  const loadProjectWithFiles = async (proj) => {
    setActiveProject(proj);
    setCurrentView('project');
    setIsSidebarOpen(false);

    const dbData = await getProjectDataFromDB(proj.id);
    if (dbData && dbData.files) {
      setActiveProject(prev => prev && prev.id === proj.id ? { ...prev, files: dbData.files } : prev);

      // Sync retroattivo automatico: se questo dispositivo ha immagini PDF in IndexedDB ma Supabase non ha ancora i loro URL cloud, le carica subito!
      const hasLocalImgs = dbData.files.some(f => Array.isArray(f.images) && f.images.some(img => img?.dataUrl && !/^https?:\/\//i.test(img.dataUrl)));
      const hasCloudImgs = (proj.files || []).some(f => Array.isArray(f.images) && f.images.some(img => img?.dataUrl && /^https?:\/\//i.test(img.dataUrl)));
      if (user?.id && hasLocalImgs && !hasCloudImgs) {
        uploadProjectImagesToCloud(user.id, proj.id, dbData.files)
          .then((cloudFiles) => {
            const mergedFiles = (proj.files?.length ? proj.files : dbData.files).map((f) => {
              const match = cloudFiles.find((cf) => cf.id === f.id || cf.name === f.name);
              return match?.images?.length ? { ...f, images: match.images } : f;
            });
            const anyUploaded = mergedFiles.some((f) => (f.images || []).length > 0);
            if (!anyUploaded) return;
            const syncedProj = { ...proj, files: mergedFiles };
            setSavedProjects((prev) => (prev || []).map((p) => (p.id === proj.id ? { ...p, files: mergedFiles } : p)));
            saveProjectToCloud(user.id, syncedProj);
          })
          .catch((e) => console.warn('Sync retroattivo immagini cloud:', e));
      }
    }
  };

  const handleNewChat = () => {
    setCurrentChatId(null);
    setMessages([]);
    setInputPrompt('');
    setAttachedFiles([]);
    setCurrentView('chat');
    setIsSidebarOpen(false);
  };

  const handleSelectChat = (chat) => {
    setCurrentChatId(chat.id);
    setMessages(chat.messages || []);
    setAttachedFiles([]);
    setCurrentView('chat');
    setIsSidebarOpen(false);
  };

  const handleDeleteChat = (e, id) => {
    e.stopPropagation();
    const updated = (conversations || []).filter(c => c.id !== id);
    setConversations(updated);
    if (user) {
      deleteChatFromCloud(user.id, id);
    }
    if (currentChatId === id) handleNewChat();
  };

  const handleDeleteProject = (e, id) => {
    e.stopPropagation();
    const updated = (savedProjects || []).filter(p => p.id !== id);
    setSavedProjects(updated);
    if (user) {
      deleteProjectFromCloud(user.id, id);
    }
    if (activeProject?.id === id) {
      setActiveProject(null);
      setCurrentView('chat');
    }
  };

  const handleStartWizard = () => {
    setWizardStep(1);
    setExamDate('');
    setPrepLevel(80);
    setExamDescription('');
    setExamType('orale');
    setLanguageStyle('automatico');
    setSourceType('my_materials');
    setWizardUploadedFiles([]);
    setExtractingCount(0);
    setLoadingProgress(0);
    setCurrentView('wizard');
    setIsSidebarOpen(false);
  };

  // -------------------------------------------------------------
  // ESPORTAZIONE PDF DELLA LEZIONE CON HTML2PDF
  // -------------------------------------------------------------
  // ESPORTAZIONE PDF VETTORIALE NATIVA (TESTO SELEZIONABILE NITIDISSIMO STILE ALGOR, CON FALLBACK HTML2PDF)
  const handleDownloadLessonPDF = async () => {
    if (!wysiwygEditorRef.current || !currentSelectedTopic) return;
    setIsExportingPDF(true);

    try {
      const topicTitle = currentSelectedTopic.title || 'Lezione';
      const examName = activeProject?.description || 'Studio';
      const dayTitle = currentDayData?.dayTitle || '';
      const dayDate = currentDayData?.date || new Date().toLocaleDateString('it-IT');
      const bodyHtml = wysiwygEditorRef.current.innerHTML;
      const { questions: tfQuestions } = splitLessonAndTrueFalse(currentSelectedTopic?.lesson || '');
      const escapePdfHtml = (s = '') => String(s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      const tfSectionHtml = tfQuestions && tfQuestions.length > 0
        ? `<section class="vf-section">
            <h2>Verifica Rapida (Vero o Falso)</h2>
            <ol class="vf-list">
              ${tfQuestions.map((q) => `<li><strong>${escapePdfHtml(q.statement)}</strong><br/><span class="vf-ans">Risposta: <strong>${q.correctAnswer ? 'Vero' : 'Falso'}</strong>${q.explanation ? ` — ${escapePdfHtml(q.explanation)}` : ''}</span></li>`).join('')}
            </ol>
          </section>`
        : '';

      const vectorHtml = `<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="UTF-8" />
  <title>${topicTitle} — Mnemora</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css" crossorigin="anonymous" />
  <style>
    @page { size: A4 portrait; margin: 16mm 17mm 18mm 17mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    html, body {
      margin: 0; padding: 0;
      background: #ffffff; color: #1e293b;
      font-family: "Plus Jakarta Sans", "Inter", -apple-system, BlinkMacSystemFont, sans-serif;
      font-size: 10.5pt; line-height: 1.68;
    }
    .doc-header {
      border-bottom: 2px solid #be123c;
      padding-bottom: 10px;
      margin-bottom: 18px;
    }
    .doc-meta {
      display: flex; justify-content: space-between; align-items: center;
      font-size: 8.5pt; color: #64748b; margin-bottom: 5px;
    }
    .doc-brand {
      color: #be123c; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase;
    }
    .doc-title {
      margin: 2px 0 4px 0; font-size: 19pt; font-weight: 800; color: #0f172a; line-height: 1.25;
    }
    .doc-subject { font-size: 9.5pt; color: #475569; }
    h1 { font-size: 16pt; font-weight: 800; color: #881337; margin: 18px 0 8px; page-break-after: avoid; break-after: avoid; }
    h2 { font-size: 13pt; font-weight: 800; color: #9f1239; margin: 18px 0 7px; page-break-after: avoid; break-after: avoid; }
    h3 { font-size: 11pt; font-weight: 700; color: #a21caf; margin: 13px 0 5px; page-break-after: avoid; break-after: avoid; }
    p { margin: 0 0 8px 0; orphans: 3; widows: 3; text-align: justify; hyphens: auto; }
    ul, ol { margin: 4px 0 10px 20px; padding: 0; }
    li { margin-bottom: 4px; page-break-inside: avoid; break-inside: avoid; text-align: justify; hyphens: auto; }
    li::marker { color: #be123c; font-weight: 700; }
    strong, b { color: #0f172a; font-weight: 700; }
    table { width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 9.5pt; page-break-inside: auto; }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; break-inside: avoid; }
    th {
      background: #fdf2f8; color: #881337; font-weight: 700; text-align: left;
      padding: 6px 9px; border: 1px solid #f3d5e0;
    }
    td { padding: 6px 9px; border: 1px solid #e2e8f0; vertical-align: top; }
    tr:nth-child(even) td { background: #fafafa; }
    .callout-box, blockquote {
      background: #fff1f2; border-left: 3.5px solid #be123c;
      padding: 9px 13px; border-radius: 6px; margin: 12px 0;
      page-break-inside: avoid; break-inside: avoid;
      color: #4c0519; font-size: 9.8pt; text-align: justify; hyphens: auto;
    }
    .lesson-image-wrapper {
      page-break-inside: avoid; break-inside: avoid;
      text-align: center; margin: 14px 0;
    }
    img { max-width: 90%; height: auto; border-radius: 8px; border: 1px solid #e2e8f0; }
    .vf-section {
      margin-top: 20px; padding: 12px 15px; background: #fdf2f8;
      border: 1px solid #f3d5e0; border-radius: 8px;
      page-break-inside: avoid; break-inside: avoid;
    }
    .vf-section h2 { margin-top: 0; font-size: 12pt; color: #881337; }
    .vf-list { margin: 6px 0 0 18px; padding: 0; }
    .vf-list li { margin-bottom: 7px; font-size: 9.8pt; }
    .vf-ans { color: #475569; font-size: 9.2pt; }
    .doc-footer {
      margin-top: 22px; padding-top: 8px; border-top: 1px solid #e2e8f0;
      display: flex; justify-content: space-between; font-size: 8.5pt; color: #94a3b8;
    }
  </style>
</head>
<body>
  <div class="doc-header">
    <div class="doc-meta">
      <span class="doc-brand">Mnemora • Compendio Didattico</span>
      <span>${dayTitle ? `${dayTitle} • ` : ''}${dayDate}</span>
    </div>
    <div class="doc-title">${topicTitle}</div>
    <div class="doc-subject"><strong>Materia:</strong> ${examName}</div>
  </div>
  <main>${bodyHtml}${tfSectionHtml}</main>
  <div class="doc-footer">
    <span>Mnemora • Compendio di Studio</span>
    <span>Esportato il ${new Date().toLocaleDateString('it-IT')}</span>
  </div>
  <script>
    window.onload = function() {
      setTimeout(function() {
        window.focus();
        window.print();
      }, 350);
    };
  </script>
</body>
</html>`;

      const printWin = window.open('', '_blank', 'width=900,height=1000');
      if (printWin) {
        printWin.document.open();
        printWin.document.write(vectorHtml);
        printWin.document.close();
      } else if (typeof window !== 'undefined' && window.html2pdf) {
        // Fallback se i popup sono bloccati
        const fallbackDiv = document.createElement('div');
        fallbackDiv.style.width = '700px';
        fallbackDiv.style.padding = '16px 20px';
        fallbackDiv.style.backgroundColor = '#ffffff';
        fallbackDiv.style.color = '#1e293b';
        fallbackDiv.innerHTML = `<h1 style="color:#881337">${topicTitle}</h1>${bodyHtml}`;
        await window.html2pdf().set({
          margin: [10, 10, 10, 10],
          filename: `${topicTitle.replace(/[^a-zA-Z0-9_-]/g, '_')}_Compendio.pdf`,
          html2canvas: { scale: 2, backgroundColor: '#ffffff', x: 0, y: 0, scrollX: 0, scrollY: 0, width: 700, windowWidth: 700 },
          jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        }).from(fallbackDiv).save();
      }
    } catch (err) {
      console.error('Errore esportazione PDF:', err);
      alert(`Errore durante la creazione del PDF: ${err.message}`);
    } finally {
      setIsExportingPDF(false);
    }
  };

  // -------------------------------------------------------------
  // GESTIONE FILE E DRAG & DROP PER LA CHAT (MAX 10 FILE)
  // -------------------------------------------------------------
  const processFilesForChat = async (filesList) => {
    const remainingSlots = 10 - attachedFiles.length;
    if (remainingSlots <= 0) {
      alert("Puoi caricare un massimo di 10 file per richiesta.");
      return;
    }

    const filesToProcess = Array.from(filesList).slice(0, remainingSlots);

    for (const file of filesToProcess) {
      const name = file.name.toLowerCase();
      const mime = (file.type || '').toLowerCase();

      try {
        if (mime.startsWith('image/')) {
          const reader = new FileReader();
          reader.onload = () => {
            setAttachedFiles(prev => [...prev.slice(0, 9), {
              id: Date.now() + Math.random(),
              name: file.name,
              size: (file.size / 1024).toFixed(1) + ' KB',
              mimeType: file.type || 'image/jpeg',
              base64: reader.result,
              isImage: true
            }]);
          };
          reader.readAsDataURL(file);
        } else {
          let text = '';
          if (name.endsWith('.pdf') || mime.includes('pdf')) {
            const buffer = await file.arrayBuffer();
            const res = await extractTextFromPdf(buffer);
            text = res?.text || '';
          } else if (name.endsWith('.docx') || mime.includes('word')) {
            const buffer = await file.arrayBuffer();
            const res = await extractTextFromDocx(buffer);
            text = res?.text || '';
          } else if (name.endsWith('.pptx') || mime.includes('presentation')) {
            const buffer = await file.arrayBuffer();
            const res = await extractTextFromPptx(buffer);
            text = res?.text || '';
          } else {
            text = await file.text();
          }

          setAttachedFiles(prev => [...prev.slice(0, 9), {
            id: Date.now() + Math.random(),
            name: file.name,
            size: (file.size / 1024).toFixed(1) + ' KB',
            mimeType: file.type || 'text/plain',
            text: text,
            isImage: false
          }]);
        }
      } catch (err) {
        console.error("Errore lettura file per chat:", err);
      }
    }
  };

  const handleChatFileSelect = (e) => {
    if (e.target.files && e.target.files.length) {
      processFilesForChat(e.target.files);
    }
    e.target.value = '';
  };

  const handleChatDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOverChat(true);
  };

  const handleChatDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOverChat(false);
  };

  const handleChatDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOverChat(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length) {
      processFilesForChat(e.dataTransfer.files);
    }
  };

  const handleRemoveAttachedChatFile = (fileId) => {
    setAttachedFiles(prev => prev.filter(f => f.id !== fileId));
  };

  // -------------------------------------------------------------
  // DETTATURA VOCALE CON OPENAI WHISPER
  // -------------------------------------------------------------
  const handleToggleVoiceRecording = async () => {
    if (isRecordingAudio) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      setIsRecordingAudio(false);
    } else {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        alert("Il tuo browser non supporta la registrazione microfonica.");
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioChunksRef.current = [];

        const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') 
          ? 'audio/webm;codecs=opus' 
          : (MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : 'audio/webm');

        const mediaRecorder = new MediaRecorder(stream, { mimeType });
        mediaRecorderRef.current = mediaRecorder;

        mediaRecorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) {
            audioChunksRef.current.push(e.data);
          }
        };

        mediaRecorder.onstop = async () => {
          stream.getTracks().forEach(track => track.stop());

          const audioBlob = new Blob(audioChunksRef.current, { type: mimeType });
          if (audioBlob.size < 500) return;

          setIsTranscribingAudio(true);

          try {
            const reader = new FileReader();
            reader.onload = async () => {
              const base64Audio = reader.result;

              const data = await callAiApi({
                action: 'transcribe_audio',
                audioBase64: base64Audio,
                audioMimeType: mimeType
              });

              if (data.text) {
                setInputPrompt(prev => prev ? `${prev.trim()} ${data.text.trim()}` : data.text.trim());
              }
            };
            reader.readAsDataURL(audioBlob);
          } catch (err) {
            console.error("Errore dettatura Whisper:", err);
          } finally {
            setIsTranscribingAudio(false);
          }
        };

        mediaRecorder.start();
        setIsRecordingAudio(true);
      } catch (err) {
        alert("Permesso microfono non concesso o errore audio.");
        setIsRecordingAudio(false);
      }
    }
  };

  // -------------------------------------------------------------
  // GESTIONE IMMAGINI NELLE LEZIONI (PASTE, UPLOAD & CONTROLLI)
  // -------------------------------------------------------------
  const insertImageAtCaret = (base64Url) => {
    if (!wysiwygEditorRef.current) return;

    wysiwygEditorRef.current.focus();
    const imgHtml = `<div class="lesson-image-wrapper my-4 text-center select-none" contenteditable="false"><img src="${base64Url}" alt="Immagine didattica" class="lesson-img rounded-2xl shadow-xl border border-geminiBorder/80 max-w-full inline-block cursor-pointer transition hover:opacity-90" style="width: 60%;" /></div><p><br></p>`;
    
    document.execCommand('insertHTML', false, imgHtml);
    handleEditorInput();
  };

  const handleEditorPaste = (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;

    for (const item of items) {
      if (item.type.startsWith('image/')) {
        e.preventDefault();
        const file = item.getAsFile();
        if (file) {
          const reader = new FileReader();
          reader.onload = () => insertImageAtCaret(reader.result);
          reader.readAsDataURL(file);
        }
        return;
      }
    }
  };

  const handleImageFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (file && file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => insertImageAtCaret(reader.result);
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  const handleSetImageWidth = (widthPercent) => {
    if (!selectedImageEl) return;
    selectedImageEl.style.width = widthPercent;
    selectedImageEl.style.maxWidth = '100%';
    selectedImageEl.style.height = 'auto';
    updateImageBoxRect(selectedImageEl);
  };

  const handleOpenCropModal = () => {
    if (!selectedImageEl) return;
    setCropImageSrc(selectedImageEl.src);
    setCropInset({ top: 0, bottom: 0, left: 0, right: 0 });
    setIsCropModalOpen(true);
  };

  const handleApplyCrop = () => {
    if (!selectedImageEl || !cropImageSrc) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const naturalW = img.naturalWidth || img.width;
      const naturalH = img.naturalHeight || img.height;

      const sx = (cropInset.left / 100) * naturalW;
      const sy = (cropInset.top / 100) * naturalH;
      const sw = naturalW * (1 - (cropInset.left + cropInset.right) / 100);
      const sh = naturalH * (1 - (cropInset.top + cropInset.bottom) / 100);

      canvas.width = Math.max(10, sw);
      canvas.height = Math.max(10, sh);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

      try {
        const croppedDataUrl = canvas.toDataURL('image/png');
        selectedImageEl.src = croppedDataUrl;
        updateImageBoxRect(selectedImageEl);
      } catch (err) {
        console.warn('Crop canvas export error:', err);
      }
      setIsCropModalOpen(false);
    };
    img.src = cropImageSrc;
  };

  const handleAlignImage = (alignClass) => {
    if (selectedImageEl) {
      const wrapper = selectedImageEl.closest('.lesson-image-wrapper');
      if (wrapper) {
        wrapper.className = `lesson-image-wrapper my-4 select-none ${alignClass}`;
        handleEditorInput();
        updateImageBoxPosition(selectedImageEl);
      }
    }
  };

  const handleDeleteImage = () => {
    if (selectedImageEl) {
      const wrapper = selectedImageEl.closest('.lesson-image-wrapper');
      if (wrapper) wrapper.remove();
      else selectedImageEl.remove();
      setSelectedImageEl(null);
      setImageBoxRect(null);
      setImageToolPos(null);
      handleEditorInput();
    }
  };

  // Wizard multi-file
  const handleWizardFilesChange = async (e) => {
    const files = Array.from(e.target.files);
    if (!files.length) return;

    const newFileEntries = files.map(file => ({
      id: Date.now() + Math.random(),
      fileRef: file,
      name: file.name,
      mimeType: file.type || 'application/octet-stream',
      size: (file.size / 1024).toFixed(1) + ' KB',
      status: 'extracting',
      extractedText: '',
      wordsCount: 0,
      pagesCount: 1,
    }));

    setWizardUploadedFiles(prev => [...prev, ...newFileEntries]);
    setExtractingCount(prev => prev + newFileEntries.length);
    e.target.value = '';

    for (const entry of newFileEntries) {
      const file = entry.fileRef;
      const name = (file.name || '').toLowerCase();
      const mime = (file.type || '').toLowerCase();

      try {
        let text = '';
        let pages = 1;
        let fileImages = [];

        if (name.endsWith('.pdf') || mime.includes('pdf')) {
          const buffer = await file.arrayBuffer();
          const res = await extractTextFromPdf(buffer);
          text = res?.text || '';
          pages = res?.pagesCount || 1;
          fileImages = res?.images || [];
        } else if (name.endsWith('.docx') || mime.includes('word')) {
          const buffer = await file.arrayBuffer();
          const res = await extractTextFromDocx(buffer);
          text = res?.text || '';
          pages = res?.pagesCount || 1;
          fileImages = res?.images || [];
        } else if (name.endsWith('.pptx') || mime.includes('presentation')) {
          const buffer = await file.arrayBuffer();
          const res = await extractTextFromPptx(buffer);
          text = res?.text || '';
          pages = res?.pagesCount || 1;
          fileImages = res?.images || [];
        } else {
          text = await file.text();
        }

        const words = text ? text.trim().split(/\s+/).length : 0;

        setWizardUploadedFiles(prev => prev.map(f => f.id === entry.id ? {
          ...f,
          status: 'ready',
          extractedText: text,
          wordsCount: words,
          pagesCount: pages,
          images: fileImages,
        } : f));

      } catch (err) {
        console.error(`Errore estrazione ${file.name}:`, err);
        setWizardUploadedFiles(prev => prev.map(f => f.id === entry.id ? {
          ...f,
          status: 'error',
          extractedText: '',
          wordsCount: 0,
          images: [],
        } : f));
      } finally {
        setExtractingCount(prev => Math.max(0, prev - 1));
      }
    }
  };

  const handleRemoveWizardFile = (fileId) => {
    setWizardUploadedFiles(prev => prev.filter(f => f.id !== fileId));
  };

  const calculateDaysLeft = (targetDateStr) => {
    if (!targetDateStr) return 30;
    try {
      const target = new Date(targetDateStr);
      if (isNaN(target.getTime())) return 30;
      const now = new Date();
      const diffTime = target.getTime() - now.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      return diffDays > 0 ? diffDays : 1;
    } catch {
      return 30;
    }
  };

  // FINALIZZAZIONE WIZARD
  const handleFinalizeGuide = async () => {
    const isOnlineSearch = sourceType === 'search_online';

    if (!isOnlineSearch) {
      const stillExtracting = wizardUploadedFiles.some(f => f.status === 'extracting');
      if (stillExtracting || extractingCount > 0) {
        alert("Attendi il completamento della lettura di tutti i file prima di proseguire.");
        return;
      }

      const readyFiles = wizardUploadedFiles.filter(f => f.status === 'ready' && f.wordsCount > 0);
      if (readyFiles.length === 0) {
        alert("Nessun testo è stato estratto dai file caricati. Assicurati che i documenti contengano testo selezionabile.");
        return;
      }
    }

    setWizardStep(4);
    setLoadingProgress(15);
    setLoadingStatusText(isOnlineSearch 
      ? `Ricerca e strutturazione accademica online per "${examDescription || 'Esame'}"...`
      : `Analisi delle fonti caricate...`
    );

    const daysTotal = calculateDaysLeft(examDate);
    // Genera subito un UUID v4 reale così IndexedDB (immagini/file) e Supabase usano ESATTAMENTE lo stesso ID!
    const projectId = (typeof crypto !== 'undefined' && crypto.randomUUID)
      ? crypto.randomUUID()
      : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
          const r = (Math.random() * 16) | 0;
          const v = c === 'x' ? r : (r & 0x3) | 0x8;
          return v.toString(16);
        });

    let currentPct = 15;
    const progressInterval = setInterval(() => {
      if (currentPct < 90) {
        currentPct += 3;
        setLoadingProgress(currentPct);
        if (currentPct === 35) setLoadingStatusText('Mappatura dei capitoli e concetti chiave...');
        if (currentPct === 65) setLoadingStatusText('Organizzazione logica del piano didattico...');
        if (currentPct === 85) setLoadingStatusText('Finalizzazione delle giornate di studio...');
      }
    }, 280);

    try {
      const readyFiles = wizardUploadedFiles.filter(f => f.status === 'ready');

      const data = await callAiApi({
        action: 'generate_syllabus',
        examDescription: examDescription,
        daysTotal: daysTotal,
        prepLevel: prepLevel,
        examType: examType,
        languageStyle: languageStyle,
        sourceType: sourceType,
        files: isOnlineSearch ? [] : readyFiles.map(f => ({
          name: f.name,
          size: f.size,
          mimeType: f.mimeType,
          text: f.extractedText,
          wordsCount: f.wordsCount
        })),
      });

      clearInterval(progressInterval);

      if (!data.schedule || !Array.isArray(data.schedule) || data.schedule.length === 0) {
        throw new Error(data.error || "Impossibile generare il piano di studio.");
      }
      refreshUsageQuota();

      setLoadingProgress(100);
      setLoadingStatusText('Piano di studio creato con successo!');

      if (!isOnlineSearch) {
        const sanitizedFilesForDB = readyFiles.map(f => ({
          id: f.id,
          name: f.name,
          size: f.size,
          mimeType: f.mimeType,
          extractedText: f.extractedText || '',
          wordsCount: f.wordsCount || 0,
          pagesCount: f.pagesCount || 1,
          images: (f.images || []).map(img => ({ id: img.id, name: img.name, dataUrl: img.dataUrl, label: img.label }))
        }));
        await saveProjectDataToDB(projectId, { files: sanitizedFilesForDB });
      }

      const newProject = {
        id: projectId,
        createdAt: new Date().toISOString(),
        examDate: examDate,
        prepLevel: prepLevel,
        description: examDescription || 'Guida allo studio personalizzata',
        examType: examType,
        languageStyle: languageStyle,
        sourceType: sourceType,
        files: isOnlineSearch ? [] : readyFiles.map(f => ({
          id: f.id,
          name: f.name,
          size: f.size,
          mimeType: f.mimeType,
          extractedText: f.extractedText || '',
          wordsCount: f.wordsCount,
          pagesCount: f.pagesCount,
        })),
        schedule: data.schedule,
        quizHistory: []
      };

      setSavedProjects(old => [newProject, ...(old || [])]);
      if (user) {
        saveProjectToCloud(user.id, newProject);
        const hasExtractedImages = !isOnlineSearch && readyFiles.some(f => (f.images || []).length > 0);
        if (hasExtractedImages) {
          uploadProjectImagesToCloud(user.id, projectId, readyFiles)
            .then((cloudFiles) => {
              const mergedFiles = (newProject.files || []).map((f) => {
                const match = cloudFiles.find((cf) => cf.id === f.id);
                return match?.images?.length ? { ...f, images: match.images } : f;
              });
              const hasAnyCloudImg = mergedFiles.some((f) => (f.images || []).length > 0);
              if (!hasAnyCloudImg) return;
              const updatedWithCloudImgs = { ...newProject, files: mergedFiles };
              setSavedProjects((prev) => (prev || []).map((p) => (p.id === projectId ? { ...p, files: mergedFiles } : p)));
              setActiveProject((prev) => (prev?.id === projectId ? { ...prev, files: mergedFiles } : prev));
              saveProjectToCloud(user.id, updatedWithCloudImgs);
            })
            .catch((e) => console.warn('Sync immagini cloud fallito:', e));
        }
      }
      setActiveProject(newProject);
      setSidebarTab('projects');

      setTimeout(() => {
        setCurrentView('project');
      }, 500);

    } catch (err) {
      clearInterval(progressInterval);
      console.error("Errore generazione syllabus:", err);
      alert(`Errore: ${err.message}`);
      setWizardStep(3);
    }
  };

  // Generazione Lezione Multi-Agente a 3 Fasi Indipendenti (anti-timeout Netlify):
  // Fase 1: Admin Planner -> Fase 2: 3 Sotto-Agenti in parallelo -> Fase 3: Macro-Agente Synth in streaming
  const handleGenerateLesson = async (dayNum, topic) => {
    if (isGeneratingLesson || !activeProject) return;
    setIsGeneratingLesson(true);
    setLessonGenStatus({ stage: 1, text: 'Analisi del programma e pianificazione delle sezioni...' });

    try {
      const dbData = await getProjectDataFromDB(activeProject.id);
      const fullFilesList = dbData?.files || activeProject.files || [];
      const lessonImagesMap = buildImagesMapFromFiles(fullFilesList);

      // Raccoglie TUTTE le altre lezioni del piano di studio per impedire ripetizioni tra lezioni
      const otherLessonTopics = [];
      (activeProject.schedule || []).forEach((d) => {
        (d.topics || []).forEach((t) => {
          if (t && t.id !== topic.id && t.title) {
            otherLessonTopics.push(`Giorno ${d.dayNumber}: ${t.title}`);
          }
        });
      });

      const preparedFiles =
        activeProject.sourceType === 'my_materials'
          ? fullFilesList.map((f) => ({
              name: f.name,
              text: f.extractedText || f.text || '',
              images: f.images ? f.images.map((img) => ({ id: img.id, name: img.name, label: img.label })) : [],
            }))
          : [];

      const commonPayload = {
        topicTitle: topic.title,
        otherLessonTopics,
        sourceType: activeProject.sourceType,
        files: preparedFiles,
        examDescription: activeProject.description,
        prepLevel: activeProject.prepLevel,
        languageStyle: activeProject.languageStyle,
      };

      // FASE 1: ADMIN PLANNER (~2-3s)
      let blueprintText = '';
      try {
        const planRes = await callAiApi({
          ...commonPayload,
          action: 'lesson_plan',
        });
        blueprintText = planRes?.blueprintText || '';
      } catch (planErr) {
        if (planErr instanceof QuotaExceededError) throw planErr;
        console.warn('Admin Planner fallback:', planErr.message);
      }

      // FASE 2: TEAMWORK — 3 SOTTO-AGENTI IN PARALLELO (3 invocazioni Netlify separate, zero timeout!)
      setLessonGenStatus({
        stage: 2,
        text: 'Teamwork AI: 3 sotto-agenti stanno sviluppando 3 versioni complete in parallelo (0/3)...',
      });

      let completedDrafts = 0;
      const draftResults = await Promise.allSettled(
        [1, 2, 3].map(async (agentIndex) => {
          const res = await callAiApi({
            ...commonPayload,
            action: 'lesson_draft',
            agentIndex,
            blueprintText,
          });
          completedDrafts += 1;
          setLessonGenStatus({
            stage: 2,
            text: `Teamwork AI: completate ${completedDrafts}/3 lezioni candidate dai sotto-agenti...`,
          });
          return {
            agent: res?.agent || `Agente ${agentIndex}`,
            draft: res?.draft || '',
          };
        })
      );

      const validDrafts = draftResults
        .filter((r) => r.status === 'fulfilled' && r.value?.draft && r.value.draft.trim().length > 200)
        .map((r) => r.value);

      // FASE 3: MACRO-AGENTE SYNTHESIZER (confronta le 3 lezioni e streamma la versione definitiva!)
      setLessonGenStatus({
        stage: 3,
        text:
          validDrafts.length > 0
            ? `Confronto e sintesi delle ${validDrafts.length} stesure per la versione definitiva...`
            : 'Redazione della lezione definitiva...',
      });

      let lessonContent = '';
      try {
        let lastRenderTs = 0;
        const synthRes = await streamAiApi(
          {
            ...commonPayload,
            action: 'lesson_synthesize',
            isLessonGeneration: true,
            blueprintText,
            drafts: validDrafts,
          },
          {
            onChunk: (_delta, fullText) => {
              const now = Date.now();
              if (wysiwygEditorRef.current && now - lastRenderTs > 140) {
                lastRenderTs = now;
                wysiwygEditorRef.current.innerHTML = renderMarkdownAndLatexToHtml(fullText, lessonImagesMap);
              }
            },
          }
        );
        lessonContent = (synthRes?.reply || '').trim();
      } catch (synthErr) {
        if (synthErr instanceof QuotaExceededError) throw synthErr;
        console.warn('Macro-Agente fallback su bozza migliore:', synthErr.message);
      }

      // Fallback di sicurezza: se lo streaming del Macro-Agente fosse interrotto, usa la bozza piu ricca tra le 3
      if (!lessonContent || lessonContent.length < 100) {
        if (validDrafts.length > 0) {
          const bestDraft = [...validDrafts].sort((a, b) => b.draft.length - a.draft.length)[0];
          lessonContent = bestDraft.draft.trim();
        } else {
          throw new Error('Nessun contenuto generato dal server. Riprova tra qualche secondo.');
        }
      }

      updateTopicLessonContent(dayNum, topic.id, lessonContent);
      if (wysiwygEditorRef.current) {
        const { cleanLesson } = splitLessonAndTrueFalse(lessonContent);
        wysiwygEditorRef.current.innerHTML = renderMarkdownAndLatexToHtml(cleanLesson, lessonImagesMap);
      }
      refreshUsageQuota();
    } catch (err) {
      if (err instanceof QuotaExceededError) {
        openBillingWithReason(err.message);
      } else {
        alert(`Errore nella generazione: ${err.message}`);
      }
    } finally {
      setIsGeneratingLesson(false);
      setLessonGenStatus({ stage: 0, text: '' });
    }
  };

  // Aggiornamento testo della lezione
  const updateTopicLessonContent = (dayNum, topicId, newContent) => {
    if (!activeProject) return;
    const updatedSchedule = (activeProject.schedule || []).map(d => {
      if (d.dayNumber === dayNum) {
        const updatedTopics = (d.topics || []).map(t => {
          if (t.id === topicId) {
            return { ...t, lesson: newContent };
          }
          return t;
        });
        return { ...d, topics: updatedTopics };
      }
      return d;
    });

    const updatedProject = { ...activeProject, schedule: updatedSchedule };
    setActiveProject(updatedProject);
    setSavedProjects(prev => (prev || []).map(p => p.id === activeProject.id ? updatedProject : p));
    if (user) {
      saveProjectToCloud(user.id, updatedProject);
    }
  };

  // Sincronizzazione in tempo reale durante la digitazione nell'editor WYSIWYG
  const handleEditorInput = () => {
    if (!wysiwygEditorRef.current || !currentDayData || !currentSelectedTopic) return;
    const rawText = wysiwygEditorRef.current.innerText || '';
    updateTopicLessonContent(currentDayData.dayNumber, currentSelectedTopic.id, rawText);
  };

  // COMANDI FORMATTAZIONE TESTO
  const applyFormattingCommand = (command, value = null) => {
    if (typeof document !== 'undefined') {
      document.execCommand('styleWithCSS', false, true);
      document.execCommand(command, false, value);
      if (wysiwygEditorRef.current) {
        wysiwygEditorRef.current.focus();
        handleEditorInput();
      }
    }
  };

  // DIMENSIONE TESTO (DA 4 A 32 PX)
  const applyCustomFontSize = (sizePx) => {
    setSelectedFontSize(sizePx);
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.rangeCount) return;

    try {
      document.execCommand('styleWithCSS', false, true);
      const range = selection.getRangeAt(0);
      const span = document.createElement('span');
      span.style.fontSize = `${sizePx}px`;
      span.appendChild(range.extractContents());
      range.insertNode(span);
      selection.removeAllRanges();
      const newRange = document.createRange();
      newRange.selectNodeContents(span);
      selection.addRange(newRange);
      handleEditorInput();
    } catch (e) {
      console.warn("Font size error:", e);
    }
  };

  // CARATTERE TESTO (FONT FAMILY)
  const applyCustomFontFamily = (fontName) => {
    setSelectedFontFamily(fontName);
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.rangeCount) return;

    try {
      document.execCommand('styleWithCSS', false, true);
      const range = selection.getRangeAt(0);
      const span = document.createElement('span');
      span.style.fontFamily = fontName;
      span.appendChild(range.extractContents());
      range.insertNode(span);
      selection.removeAllRanges();
      const newRange = document.createRange();
      newRange.selectNodeContents(span);
      selection.addRange(newRange);
      handleEditorInput();
    } catch (e) {
      console.warn("Font family error:", e);
    }
  };

  // ALLINEAMENTO TESTO
  const applyAlignment = (alignType) => {
    document.execCommand('styleWithCSS', false, true);
    if (alignType === 'left') document.execCommand('justifyLeft', false, null);
    else if (alignType === 'center') document.execCommand('justifyCenter', false, null);
    else if (alignType === 'right') document.execCommand('justifyRight', false, null);
    else if (alignType === 'justify') document.execCommand('justifyFull', false, null);
    handleEditorInput();
  };

  // RISCRITTURA DA POPUP FLUTTUANTE
  const handleRewriteFromPopup = async (mode) => {
    if (!floatingPopup || !floatingPopup.text || isRewriting) return;

    const selectedText = floatingPopup.text;
    const targetRange = floatingPopup.range;
    setIsRewriting(true);

    try {
      const data = await callAiApi({
        action: 'rewrite_selection',
        selectedText: selectedText,
        rewriteMode: mode,
        fullContext: currentSelectedTopic?.title || '',
      });

      const newRewrittenText = data.rewrittenText;
      const formattedHtmlReplacement = renderMarkdownAndLatexToHtml(newRewrittenText);

      if (targetRange) {
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = formattedHtmlReplacement;
        targetRange.deleteContents();
        const frag = document.createDocumentFragment();
        while (tempDiv.firstChild) {
          frag.appendChild(tempDiv.firstChild);
        }
        targetRange.insertNode(frag);
        handleEditorInput();
      }

      setFloatingPopup(null);
      refreshUsageQuota();
    } catch (err) {
      if (err instanceof QuotaExceededError) {
        openBillingWithReason(err.message);
      } else {
        alert(`Errore: ${err.message}`);
      }
    } finally {
      setIsRewriting(false);
    }
  };

  // DETTATURA VOCALE CHAT DELLA LEZIONE CON WHISPER
  const handleToggleLessonVoiceRecording = async () => {
    if (isRecordingLessonAudio) {
      if (lessonMediaRecorderRef.current && lessonMediaRecorderRef.current.state !== 'inactive') {
        lessonMediaRecorderRef.current.stop();
      }
      setIsRecordingLessonAudio(false);
    } else {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        alert("Il tuo browser non supporta la registrazione microfonica.");
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        lessonAudioChunksRef.current = [];

        const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') 
          ? 'audio/webm;codecs=opus' 
          : (MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : 'audio/webm');

        const mediaRecorder = new MediaRecorder(stream, { mimeType });
        lessonMediaRecorderRef.current = mediaRecorder;

        mediaRecorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) {
            lessonAudioChunksRef.current.push(e.data);
          }
        };

        mediaRecorder.onstop = async () => {
          stream.getTracks().forEach(track => track.stop());

          const audioBlob = new Blob(lessonAudioChunksRef.current, { type: mimeType });
          if (audioBlob.size < 500) return;

          setIsTranscribingLessonAudio(true);

          try {
            const reader = new FileReader();
            reader.onload = async () => {
              const base64Audio = reader.result;

              const data = await callAiApi({
                action: 'transcribe_audio',
                audioBase64: base64Audio,
                audioMimeType: mimeType
              });

              if (data.text) {
                setLessonChatInput(prev => prev ? `${prev.trim()} ${data.text.trim()}` : data.text.trim());
              }
            };
            reader.readAsDataURL(audioBlob);
          } catch (err) {
            console.error("Errore dettatura Whisper lezione:", err);
          } finally {
            setIsTranscribingLessonAudio(false);
          }
        };

        mediaRecorder.start();
        setIsRecordingLessonAudio(true);
      } catch (err) {
        alert("Permesso microfono non concesso o errore audio.");
        setIsRecordingLessonAudio(false);
      }
    }
  };

    // CHATBOT LEZIONE: MODIFICA DIRETTA
  const handleSendLessonChatMessage = async (preset = null) => {
    const promptText = (preset || lessonChatInput).trim();
    if (!promptText || isLessonChatLoading || !currentSelectedTopic?.lesson) return;

    const currentDocText = wysiwygEditorRef.current ? (wysiwygEditorRef.current.innerText || currentSelectedTopic.lesson) : currentSelectedTopic.lesson;

    const userMsg = { role: 'user', text: promptText };
    const updatedHistory = [...lessonChatMessages, userMsg];
    setLessonChatMessages(updatedHistory);
    setLessonChatInput('');
    setIsLessonChatLoading(true);

    try {
      const data = await callAiApi({
        action: 'lesson_chat',
        prompt: promptText,
        lessonContent: currentDocText,
        lessonChatHistory: updatedHistory,
      });

      if (data.hasUpdatedLesson && data.updatedLessonContent) {
        setPreviousLessonBackup(currentDocText);
        updateTopicLessonContent(currentDayData.dayNumber, currentSelectedTopic.id, data.updatedLessonContent);
        if (wysiwygEditorRef.current) {
          const dbData = activeProject?.id ? await getProjectDataFromDB(activeProject.id) : null;
          const imgMap = buildImagesMapFromFiles(dbData?.files || activeProject?.files || []);
          wysiwygEditorRef.current.innerHTML = renderMarkdownAndLatexToHtml(data.updatedLessonContent, imgMap);
        }
      }

      const aiMsg = {
        role: 'assistant',
        text: data.reply,
        hasUpdatedLesson: data.hasUpdatedLesson,
      };

      setLessonChatMessages([...updatedHistory, aiMsg]);
      refreshUsageQuota();
    } catch (err) {
      if (err instanceof QuotaExceededError) {
        openBillingWithReason(err.message);
      }
      setLessonChatMessages([...updatedHistory, { role: 'assistant', text: `Si è verificato un errore: ${err.message}` }]);
    } finally {
      setIsLessonChatLoading(false);
    }
  };

  const handleUndoChatbotChange = () => {
    if (previousLessonBackup && currentDayData && currentSelectedTopic) {
      updateTopicLessonContent(currentDayData.dayNumber, currentSelectedTopic.id, previousLessonBackup);
      if (wysiwygEditorRef.current) {
        wysiwygEditorRef.current.innerHTML = renderMarkdownAndLatexToHtml(previousLessonBackup);
      }
      setPreviousLessonBackup(null);
      alert("Modifica del chatbot annullata.");
    }
  };

  // -----------------------------------------------------------------
  // LOGICA VERIFICA COMPETENZE & GRADO DI PREPARAZIONE
  // -----------------------------------------------------------------
  const getAllProjectTopics = () => {
    if (!activeProject || !Array.isArray(activeProject.schedule)) return [];
    const list = [];
    activeProject.schedule.forEach(d => {
      if (Array.isArray(d.topics)) {
        d.topics.forEach(t => {
          list.push({
            id: t.id,
            title: t.title,
            dayNumber: d.dayNumber,
            dayTitle: d.dayTitle,
            hasLesson: Boolean(t.lesson),
            quizScore: t.quizScore || null
          });
        });
      }
    });
    return list;
  };

  const handleOpenGeneralQuizModal = () => {
    const allTopics = getAllProjectTopics();
    setSelectedTopicsForQuiz(allTopics.map(t => t.title));
    setIsSingleLessonQuiz(false);
    setQuizStep(1);
    setIsQuizModalOpen(true);
    setQuizQuestions([]);
    setUserAnswers({});
    setMatchingSelections({});
    setImmediateEvaluations({});
  };

  const handleOpenSingleLessonQuizModal = () => {
    if (!currentSelectedTopic) return;
    setSelectedTopicsForQuiz([currentSelectedTopic.title]);
    setIsSingleLessonQuiz(true);
    setQuizNumQuestions(5);
    setQuizStep(2);
    setIsQuizModalOpen(true);
    setQuizQuestions([]);
    setUserAnswers({});
    setMatchingSelections({});
    setImmediateEvaluations({});
  };

  const handleToggleSelectAllTopics = () => {
    const allTopics = getAllProjectTopics();
    if (selectedTopicsForQuiz.length === allTopics.length) {
      setSelectedTopicsForQuiz([]);
    } else {
      setSelectedTopicsForQuiz(allTopics.map(t => t.title));
    }
  };

  const handleToggleTopicSelection = (topicTitle) => {
    if (selectedTopicsForQuiz.includes(topicTitle)) {
      setSelectedTopicsForQuiz(prev => prev.filter(t => t !== topicTitle));
    } else {
      setSelectedTopicsForQuiz(prev => [...prev, topicTitle]);
    }
  };

  const handleToggleQuestionType = (typeId) => {
    if (quizQuestionTypes.includes(typeId)) {
      if (quizQuestionTypes.length > 1) {
        setQuizQuestionTypes(prev => prev.filter(t => t !== typeId));
      }
    } else {
      setQuizQuestionTypes(prev => [...prev, typeId]);
    }
  };

  const handleGenerateQuizSession = async () => {
    if (selectedTopicsForQuiz.length === 0) {
      alert("Seleziona almeno una lezione da includere nella prova.");
      return;
    }

    setQuizStep(3);

    try {
      const dbData = await getProjectDataFromDB(activeProject.id);
      const files = dbData?.files || activeProject.files || [];

      const data = await callAiApi({
        action: 'generate_quiz',
        topicsList: selectedTopicsForQuiz,
        questionTypes: quizQuestionTypes,
        numQuestions: quizNumQuestions,
        difficulty: quizDifficulty,
        examDescription: activeProject.description,
        sourceType: activeProject.sourceType,
        files: activeProject.sourceType === 'my_materials' ? files : [],
      });

      if (!data.questions || !Array.isArray(data.questions) || data.questions.length === 0) {
        throw new Error(data.error || "Impossibile generare le domande di verifica.");
      }

      setQuizQuestions(data.questions);
      setCurrentQuestionIndex(0);
      setUserAnswers({});
      setMatchingSelections({});
      setImmediateEvaluations({});
      setQuizStep(4);
      refreshUsageQuota();
    } catch (err) {
      if (err instanceof QuotaExceededError) {
        openBillingWithReason(err.message);
      } else {
        alert(`Errore generazione verifica: ${err.message}`);
      }
      setQuizStep(2);
    }
  };

  const evaluateCompletionIntelligently = (userAns, correctAns, altAnswers = [], explanation = '') => {
    if (!userAns || !userAns.trim()) {
      return { 
        isCorrect: false, 
        score: 0, 
        feedback: `Non hai inserito alcuna risposta. Il termine corretto atteso era: "${correctAns}".` 
      };
    }

    const cleanUser = userAns.trim().toLowerCase();
    const cleanCorrect = (correctAns || '').trim().toLowerCase();
    
    if (cleanUser === cleanCorrect) {
      return { 
        isCorrect: true, 
        score: 30, 
        feedback: `Perfetto! Risposta corretta (30/30). ${explanation}` 
      };
    }

    if (Array.isArray(altAnswers) && altAnswers.some(alt => alt.trim().toLowerCase() === cleanUser)) {
      return { 
        isCorrect: true, 
        score: 30, 
        feedback: `Ottimo! La risposta "${userAns}" è corretta (30/30). ${explanation}` 
      };
    }

    const userWords = cleanUser.split(/\s+/).filter(w => w.length > 2);
    const correctWords = cleanCorrect.split(/\s+/).filter(w => w.length > 2);
    const hasOverlap = userWords.some(w => cleanCorrect.includes(w)) || correctWords.some(w => cleanUser.includes(w));

    if (hasOverlap) {
      return {
        isCorrect: true,
        score: 27,
        feedback: `Molto bene! Hai individuato il concetto fondamentale ("${userAns}"). La dicitura specialistica più precisa è "${correctAns}". ${explanation}`
      };
    }

    return {
      isCorrect: false,
      score: 10,
      feedback: `Il termine specifico richiesto dalla domanda era "${correctAns}". ${explanation}`
    };
  };

  const handleEvaluateCurrentOpenAnswer = async (q) => {
    const studentAnswer = (userAnswers[q.id] || '').trim();
    if (!studentAnswer) {
      alert("Scrivi la tua risposta prima di richiedere la valutazione.");
      return;
    }

    setIsEvaluatingOpen(true);
    try {
      const data = await callAiApi({
        action: 'evaluate_open_answer',
        question: q.question,
        idealAnswerCriteria: q.idealAnswerCriteria,
        studentAnswer: studentAnswer,
        topicTitle: q.topicTitle,
      });

      setImmediateEvaluations(prev => ({
        ...prev,
        [q.id]: data
      }));
      refreshUsageQuota();
    } catch (err) {
      if (err instanceof QuotaExceededError) {
        openBillingWithReason(err.message);
      } else {
        alert(`Errore valutazione risposta: ${err.message}`);
      }
    } finally {
      setIsEvaluatingOpen(false);
    }
  };

  const handleCheckImmediateAnswer = (q) => {
    if (q.type === 'aperta') {
      handleEvaluateCurrentOpenAnswer(q);
      return;
    }

    let evaluation = { isCorrect: false, score: 0, feedback: '' };
    const userAns = userAnswers[q.id];

    if (q.type === 'scelta_multipla') {
      const isCorrect = (userAns || '').trim().toLowerCase() === (q.correctAnswer || '').trim().toLowerCase();
      evaluation = {
        isCorrect,
        score: isCorrect ? 30 : 0,
        feedback: isCorrect ? `Risposta esatta! ${q.explanation || ''}` : `Risposta non corretta. Quella esatta è: "${q.correctAnswer}". ${q.explanation || ''}`
      };
    } else if (q.type === 'completamento') {
      evaluation = evaluateCompletionIntelligently(userAns, q.correctAnswer, q.alternativeAnswers, q.explanation);
    } else if (q.type === 'accoppiamento') {
      const userPairs = matchingSelections[q.id] || {};
      const totalPairs = q.matchingPairs?.length || 0;
      let matchedCount = 0;
      (q.matchingPairs || []).forEach((pair, idx) => {
        if (userPairs[idx] === pair.right) matchedCount++;
      });
      const isCorrect = matchedCount === totalPairs && totalPairs > 0;
      const score = Math.round((matchedCount / Math.max(1, totalPairs)) * 30);
      evaluation = {
        isCorrect: score >= 18,
        score: score,
        feedback: isCorrect 
          ? `Tutte le associazioni sono corrette! (30/30)` 
          : `Hai associato correttamente ${matchedCount} su ${totalPairs} elementi. (${score}/30). ${q.explanation || ''}`
      };
    }

    setImmediateEvaluations(prev => ({
      ...prev,
      [q.id]: evaluation
    }));
  };

  const calculateFinalQuizScore = () => {
    if (!quizQuestions.length) return { total: 0, correct: 0, percentage: 0, averageScore: 0 };
    let correctCount = 0;
    let totalScore = 0;

    quizQuestions.forEach(q => {
      const ev = immediateEvaluations[q.id];
      if (ev) {
        if (ev.isCorrect) correctCount++;
        totalScore += (ev.score !== undefined ? ev.score : (ev.isCorrect ? 30 : 0));
      } else {
        const userAns = userAnswers[q.id];
        if (q.type === 'scelta_multipla' && (userAns || '').trim().toLowerCase() === (q.correctAnswer || '').trim().toLowerCase()) {
          correctCount++;
          totalScore += 30;
        }
      }
    });

    const percentage = Math.round((correctCount / quizQuestions.length) * 100);
    const averageScore = Math.round(totalScore / quizQuestions.length);
    return { total: quizQuestions.length, correct: correctCount, percentage, averageScore };
  };

  const handleFinishQuiz = () => {
    quizQuestions.forEach(q => {
      if (!immediateEvaluations[q.id]) {
        handleCheckImmediateAnswer(q);
      }
    });

    const results = calculateFinalQuizScore();

    if (activeProject) {
      const newHistoryEntry = {
        date: new Date().toISOString(),
        score: results.averageScore,
        percentage: results.percentage,
        topics: selectedTopicsForQuiz,
        numQuestions: quizQuestions.length
      };

      const updatedHistory = [newHistoryEntry, ...(activeProject.quizHistory || [])];

      let updatedSchedule = activeProject.schedule;
      if (isSingleLessonQuiz && currentSelectedTopic && currentDayData) {
        updatedSchedule = (activeProject.schedule || []).map(d => {
          if (d.dayNumber === currentDayData.dayNumber) {
            const updatedTopics = (d.topics || []).map(t => {
              if (t.id === currentSelectedTopic.id) {
                return { ...t, quizScore: results.averageScore };
              }
              return t;
            });
            return { ...d, topics: updatedTopics };
          }
          return d;
        });
      }

      // Salva automaticamente in Banca degli Errori le domande del quiz sbagliate
      const existingErrors = activeProject.errorBank || [];
      const newQuizErrors = [];
      (quizQuestions || []).forEach((q) => {
        const ev = immediateEvaluations[q.id];
        const isWrong = ev ? (ev.isCorrect === false || (typeof ev.score === 'number' && ev.score < 18)) : false;
        if (isWrong && q.question && !existingErrors.some((e) => e.question === q.question)) {
          newQuizErrors.push({
            id: `err_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            question: q.question,
            correctAnswer: String(q.correctAnswer || q.idealAnswerCriteria || 'Vedi spiegazione'),
            explanation: q.explanation || ev?.feedback || '',
            topicTitle: currentSelectedTopic?.title || (selectedTopicsForQuiz || []).join(', ') || activeProject.description || 'Quiz',
            createdAt: new Date().toISOString(),
          });
        }
      });

      const updatedProj = {
        ...activeProject,
        quizHistory: updatedHistory,
        schedule: updatedSchedule,
        errorBank: [...newQuizErrors, ...existingErrors],
      };
      setActiveProject(updatedProj);
      setSavedProjects(prev => (prev || []).map(p => p.id === activeProject.id ? updatedProj : p));
      if (user) {
        saveProjectToCloud(user.id, updatedProj);
      }
    }

    setQuizStep(5);
  };

  const calculateOverallReadiness = () => {
    if (!activeProject) return { percentage: 0, label: 'Inizio percorso', averageQuizScore: 0, testsCount: 0 };

    const globalProg = calculateGlobalProgress();
    const studiedPercent = globalProg.percent;

    const history = activeProject.quizHistory || [];
    const testsCount = history.length;

    let avgQuizScore = 0;
    if (testsCount > 0) {
      const sum = history.reduce((acc, h) => acc + (h.score || 0), 0);
      avgQuizScore = Math.round(sum / testsCount);
    }

    const quizScorePercentage = Math.round((avgQuizScore / 30) * 100);

    let finalReadiness = 0;
    if (testsCount === 0) {
      finalReadiness = Math.round(studiedPercent * 0.7);
    } else {
      finalReadiness = Math.round((studiedPercent * 0.4) + (quizScorePercentage * 0.6));
    }

    finalReadiness = Math.max(0, Math.min(100, finalReadiness));

    let label = 'Basi in costruzione';
    if (finalReadiness >= 90) label = 'Padronanza Eccellente (Livello 30 e Lode)';
    else if (finalReadiness >= 75) label = 'Padronanza Approfondita (Voto Alto)';
    else if (finalReadiness >= 55) label = 'Buona Preparazione Generale';
    else if (finalReadiness >= 30) label = 'Conoscenza di Base';

    return {
      percentage: finalReadiness,
      label,
      averageQuizScore: avgQuizScore,
      testsCount
    };
  };

  const handleToggleTopicComplete = (dayNum, topicId) => {
    if (!activeProject) return;
    const updatedSchedule = (activeProject.schedule || []).map(d => {
      if (d.dayNumber === dayNum) {
        const updatedTopics = (d.topics || []).map(t => {
          if (t.id === topicId) {
            return { ...t, completed: !t.completed };
          }
          return t;
        });
        return { ...d, topics: updatedTopics };
      }
      return d;
    });

    const updatedProject = { ...activeProject, schedule: updatedSchedule };
    setActiveProject(updatedProject);
    setSavedProjects(prev => (prev || []).map(p => p.id === activeProject.id ? updatedProject : p));
    if (user) {
      saveProjectToCloud(user.id, updatedProject);
    }
  };

  const calculateGlobalProgress = () => {
    if (!activeProject || !Array.isArray(activeProject.schedule)) {
      return { completed: 0, total: 0, percent: 0 };
    }
    let total = 0;
    let completed = 0;
    activeProject.schedule.forEach(d => {
      if (d && Array.isArray(d.topics)) {
        d.topics.forEach(t => {
          total++;
          if (t && t.completed) completed++;
        });
      }
    });
    const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { completed, total, percent };
  };

  // Chat Homepage: invio messaggi con multi-file (fino a 10 file)
  const handleSendMessage = async (textToSend = inputPrompt) => {
    const prompt = textToSend.trim();
    if (!prompt && attachedFiles.length === 0) return;
    if (isLoading) return;

    const userMessage = {
      role: 'user',
      text: prompt,
      files: attachedFiles.map(f => ({ name: f.name, size: f.size, isImage: f.isImage })),
    };

    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    setInputPrompt('');
    const filesPayload = [...attachedFiles];
    setAttachedFiles([]);
    setIsLoading(true);

    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }

    try {
      // Streaming SSE in tempo reale (Gemini Flash)
      setMessages([...newMessages, { role: 'assistant', text: '' }]);

      const { reply } = await streamAiApi(
        {
          prompt: prompt,
          history: messages,
          files: filesPayload,
        },
        {
          onChunk: (_delta, fullText) => {
            setMessages([...newMessages, { role: 'assistant', text: fullText }]);
          }
        }
      );

      const aiMessage = { role: 'assistant', text: reply || 'Nessuna risposta generata.' };
      const updatedMessages = [...newMessages, aiMessage];
      setMessages(updatedMessages);
      refreshUsageQuota();

      let chatId = currentChatId;
      if (!chatId) {
        chatId = Date.now().toString();
        setCurrentChatId(chatId);
        const title = prompt ? (prompt.slice(0, 28) + (prompt.length > 28 ? '...' : '')) : (filesPayload[0]?.name || 'Nuova sessione');
        setConversations([{ id: chatId, title, messages: updatedMessages }, ...(conversations || [])]);
        if (user) {
          saveChatToCloud(user.id, { id: chatId, title, messages: updatedMessages });
        }
      } else {
        setConversations((conversations || []).map(c => c.id === chatId ? { ...c, messages: updatedMessages } : c));
        if (user) {
          saveChatToCloud(user.id, { id: chatId, title: conversations.find(c => c.id === chatId)?.title || 'Conversazione', messages: updatedMessages });
        }
      }
    } catch (err) {
      if (err instanceof QuotaExceededError) {
        openBillingWithReason(err.message);
      }
      setMessages([...newMessages, { role: 'assistant', text: `Si è verificato un errore: ${err.message}` }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  // Copia risposta AI negli appunti mantenendo la formattazione (HTML Rich Text + testo pulito)
  const handleCopyFormattedMessage = async (rawText, idx) => {
    try {
      const html = renderMarkdownAndLatexToHtml(rawText || '');
      const tempDiv = document.createElement('div');
      tempDiv.innerHTML = html;
      const plainText = tempDiv.innerText || rawText || '';

      if (typeof window !== 'undefined' && navigator.clipboard && typeof window.ClipboardItem !== 'undefined') {
        const htmlBlob = new Blob(
          [`<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; line-height: 1.6;">${html}</div>`],
          { type: 'text/html' }
        );
        const textBlob = new Blob([plainText], { type: 'text/plain' });
        await navigator.clipboard.write([
          new window.ClipboardItem({
            'text/html': htmlBlob,
            'text/plain': textBlob,
          }),
        ]);
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(plainText);
      }
      setCopiedMsgIdx(idx);
      setTimeout(() => setCopiedMsgIdx((prev) => (prev === idx ? null : prev)), 2000);
    } catch (err) {
      console.warn('Copia formattata fallback:', err);
      try {
        await navigator.clipboard.writeText(rawText || '');
        setCopiedMsgIdx(idx);
        setTimeout(() => setCopiedMsgIdx((prev) => (prev === idx ? null : prev)), 2000);
      } catch {
        alert('Impossibile copiare negli appunti.');
      }
    }
  };

  // Modifica un messaggio utente già inviato e rigenera automaticamente la risposta AI
  const handleSaveEditedUserMessage = async (idx) => {
    const editedPrompt = editingMsgText.trim();
    if (!editedPrompt || isLoading) return;

    const priorHistory = messages.slice(0, idx);
    const originalMsg = messages[idx] || {};
    const updatedUserMsg = { ...originalMsg, role: 'user', text: editedPrompt };
    const newMessages = [...priorHistory, updatedUserMsg];

    setEditingMsgIdx(null);
    setEditingMsgText('');
    setMessages([...newMessages, { role: 'assistant', text: '' }]);
    setIsLoading(true);

    try {
      const { reply } = await streamAiApi(
        {
          prompt: editedPrompt,
          history: priorHistory,
          files: [],
        },
        {
          onChunk: (_delta, fullText) => {
            setMessages([...newMessages, { role: 'assistant', text: fullText }]);
          },
        }
      );

      const aiMessage = { role: 'assistant', text: reply || 'Nessuna risposta generata.' };
      const updatedMessages = [...newMessages, aiMessage];
      setMessages(updatedMessages);
      refreshUsageQuota();

      if (currentChatId) {
        const existingTitle = conversations.find((c) => c.id === currentChatId)?.title || editedPrompt.slice(0, 28);
        setConversations((conversations || []).map((c) => (c.id === currentChatId ? { ...c, messages: updatedMessages } : c)));
        if (user) {
          saveChatToCloud(user.id, { id: currentChatId, title: existingTitle, messages: updatedMessages });
        }
      }
    } catch (err) {
      if (err instanceof QuotaExceededError) {
        openBillingWithReason(err.message);
      }
      setMessages([...newMessages, { role: 'assistant', text: `Si è verificato un errore: ${err.message}` }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleTextareaInput = (e) => {
    setInputPrompt(e.target.value);
    e.target.style.height = 'auto';
    e.target.style.height = Math.min(e.target.scrollHeight, 180) + 'px';
  };

  const getPrepLabel = (lvl) => {
    if (lvl <= 35) return 'Basi minime essenziali (Superamento)';
    if (lvl <= 65) return 'Buona conoscenza generale';
    if (lvl <= 85) return 'Studio approfondito (Voto alto)';
    return 'Padronanza totale & Dettagli (30 e Lode)';
  };

  const totalFilesSelected = wizardUploadedFiles.length;
  const totalFilesReady = wizardUploadedFiles.filter(f => f.status === 'ready').length;
  const isAnyFileExtracting = extractingCount > 0 || wizardUploadedFiles.some(f => f.status === 'extracting');

  const fontSizes = [4, 6, 8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 26, 28, 30, 32];
  const allProjectTopics = getAllProjectTopics();
  const currentQuizQ = quizQuestions[currentQuestionIndex];
  const readiness = calculateOverallReadiness();

  // STATO FREEMIUM / PRO (Le quote sono verificate lato server; il piano Free accede a tutta la piattaforma)
  const isPro = Boolean(
    userProfile?.subscription_status === 'active' ||
    userProfile?.is_premium ||
    usageInfo?.pro
  );
  const currentTier = (usageInfo?.tier || userProfile?.plan_tier || (isPro ? 'pro' : 'free')).toLowerCase();
  const currentTierLabel =
    currentTier === 'ultra' ? 'Ultra' :
    currentTier === 'pro' ? 'Pro' :
    currentTier === 'plus' ? 'Plus' : 'Free';

  const handleDeleteAccount = async () => {
    if (deleteAccountConfirm.trim().toUpperCase() !== 'ELIMINA') {
      setDeleteAccountError('Digita ELIMINA per confermare la cancellazione definitiva.');
      return;
    }
    setDeleteAccountError('');
    setIsDeletingAccount(true);
    try {
      const token = await getAccessToken();
      const res = await fetch('/.netlify/functions/delete-account', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Impossibile completare la cancellazione dell account.');
      }
      try {
        localStorage.removeItem('study_ai_projects');
        localStorage.removeItem('study_ai_chats');
      } catch {
        // ignore
      }
      setIsDeleteAccountModalOpen(false);
      setDeleteAccountConfirm('');
      await handleSignOut();
      alert('Il tuo account e tutti i tuoi dati personali sono stati eliminati definitivamente.');
    } catch (err) {
      setDeleteAccountError(err.message || 'Errore durante la cancellazione.');
    } finally {
      setIsDeletingAccount(false);
    }
  };

  const handleSaveConceptMaps = (nextMaps) => {
    if (!activeProject) return;
    const updatedProject = { ...activeProject, conceptMaps: nextMaps };
    setActiveProject(updatedProject);
    setSavedProjects(prev => (prev || []).map(p => p.id === activeProject.id ? updatedProject : p));
    if (user?.id) {
      saveProjectToCloud(user.id, updatedProject);
    }
  };

  const handleSaveFlashcards = (nextCards) => {
    if (!activeProject) return;
    const updatedProject = { ...activeProject, flashcards: nextCards };
    setActiveProject(updatedProject);
    setSavedProjects(prev => (prev || []).map(p => p.id === activeProject.id ? updatedProject : p));
    if (user?.id) saveProjectToCloud(user.id, updatedProject);
  };

  const handleAddErrorToBank = ({ question, correctAnswer, explanation = '', topicTitle = '' }) => {
    if (!activeProject || !question) return;
    const existing = activeProject.errorBank || [];
    if (existing.some((e) => e.question === question)) return;
    const newEntry = {
      id: `err_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      question,
      correctAnswer: String(correctAnswer || ''),
      explanation,
      topicTitle: topicTitle || currentSelectedTopic?.title || activeProject.description || 'Ripasso',
      createdAt: new Date().toISOString(),
    };
    const updatedProject = { ...activeProject, errorBank: [newEntry, ...existing] };
    setActiveProject(updatedProject);
    setSavedProjects(prev => (prev || []).map(p => p.id === activeProject.id ? updatedProject : p));
    if (user?.id) saveProjectToCloud(user.id, updatedProject);
  };

  const handleResolveError = (errId) => {
    if (!activeProject) return;
    const updatedProject = {
      ...activeProject,
      errorBank: (activeProject.errorBank || []).filter((e) => e.id !== errId),
    };
    setActiveProject(updatedProject);
    setSavedProjects(prev => (prev || []).map(p => p.id === activeProject.id ? updatedProject : p));
    if (user?.id) saveProjectToCloud(user.id, updatedProject);
  };

  const handleClearErrorBank = () => {
    if (!activeProject) return;
    const updatedProject = { ...activeProject, errorBank: [] };
    setActiveProject(updatedProject);
    setSavedProjects(prev => (prev || []).map(p => p.id === activeProject.id ? updatedProject : p));
    if (user?.id) saveProjectToCloud(user.id, updatedProject);
  };

  const handleSaveGlossary = (nextEntries) => {
    if (!activeProject) return;
    const updatedProject = { ...activeProject, glossary: nextEntries };
    setActiveProject(updatedProject);
    setSavedProjects(prev => (prev || []).map(p => p.id === activeProject.id ? updatedProject : p));
    if (user?.id) saveProjectToCloud(user.id, updatedProject);
  };

  const handleSaveRecordedLecture = ({ title, notes }) => {
    if (!activeProject || !notes) return;
    const newTopicId = `rec_${Date.now()}`;
    const targetDayNum = currentDayData?.dayNumber || activeProject.schedule?.[0]?.dayNumber || 1;
    const updatedSchedule = (activeProject.schedule || []).map((d) =>
      d.dayNumber === targetDayNum
        ? {
            ...d,
            topics: [
              ...(d.topics || []),
              {
                id: newTopicId,
                title: title || 'Sbobina Lezione in Aula',
                completed: false,
                lesson: notes,
              },
            ],
          }
        : d
    );
    const updatedProject = { ...activeProject, schedule: updatedSchedule };
    setActiveProject(updatedProject);
    setSavedProjects(prev => (prev || []).map(p => p.id === activeProject.id ? updatedProject : p));
    if (user?.id) saveProjectToCloud(user.id, updatedProject);
    setSelectedDayNumber(targetDayNum);
    setSelectedTopicId(newTopicId);
    setLessonStudyTab('compendio');
    setCurrentView('day_detail');
  };

  const handleShareCurrentLesson = async () => {
    if (!user?.id) {
      alert('Accedi al tuo account per creare un link pubblico condivisibile.');
      return;
    }
    if (!currentSelectedTopic?.lesson) return;
    try {
      const { cleanLesson } = splitLessonAndTrueFalse(currentSelectedTopic.lesson);
      const imagesMap = buildImagesMapFromFiles(activeProject?.files || []);
      const res = await createSharedItem(user.id, {
        itemType: 'lesson',
        title: currentSelectedTopic.title || 'Lezione Mnemora',
        subtitle: activeProject?.description || 'Compendio Didattico',
        payload: { lesson: cleanLesson, imagesMap },
      });
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(res.url);
      }
      setShareToast(`Link copiato! Condividilo su WhatsApp/Telegram: ${res.url}`);
      setTimeout(() => setShareToast(''), 5500);
    } catch (err) {
      alert(err.message || 'Errore nella creazione del link pubblico.');
    }
  };

  const handleDownloadLessonWord = () => {
    if (!wysiwygEditorRef.current || !currentSelectedTopic) return;
    const { questions } = splitLessonAndTrueFalse(currentSelectedTopic?.lesson || '');
    exportLessonToWord({
      topicTitle: currentSelectedTopic.title || 'Lezione',
      examName: activeProject?.description || 'Studio',
      bodyHtml: wysiwygEditorRef.current.innerHTML,
      tfQuestions: questions,
    });
  };

  const handleDownloadFullCoursePDF = async () => {
    if (!activeProject) return;
    const dbData = await getProjectDataFromDB(activeProject.id);
    const filesForImgs = dbData?.files?.length ? dbData.files : (activeProject.files || []);
    const imagesMap = buildImagesMapFromFiles(filesForImgs);
    exportFullCoursePDF({
      activeProject,
      renderMarkdownAndLatexToHtml,
      splitLessonAndTrueFalse,
      imagesMap,
    });
  };

  // Lettore vocale integrato (Audio-Lezione TTS stile Algor Education)
  const handleStopSpeaking = () => {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setIsSpeakingLesson(false);
  };

  const handleToggleSpeakLesson = () => {
    if (typeof window === 'undefined' || !window.speechSynthesis) {
      alert('Il tuo browser non supporta la sintesi vocale.');
      return;
    }
    if (isSpeakingLesson) {
      handleStopSpeaking();
      return;
    }
    const rawText = (wysiwygEditorRef.current?.innerText || currentSelectedTopic?.lesson || '')
      .replace(/[#*_`>$]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!rawText) {
      alert('Genera prima la lezione per ascoltarla.');
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(rawText.slice(0, 12000));
    utterance.lang = getSpeechLocale(lang);
    utterance.rate = speechRate;
    utterance.onend = () => setIsSpeakingLesson(false);
    utterance.onerror = () => setIsSpeakingLesson(false);
    setIsSpeakingLesson(true);
    window.speechSynthesis.speak(utterance);
  };

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, [selectedTopicId, currentView]);

  const handleAcceptTos = async () => {
    if (!tosChecked || !recessoChecked) return;
    const now = new Date().toISOString();
    if (user?.id && typeof window !== 'undefined') {
      localStorage.setItem('minerva_tos_accepted_' + user.id, now);
      if (typeof supabase !== 'undefined' && supabase && isValidUUID(user.id)) {
        try {
          await supabase.from('profiles').update({ tos_accepted_at: now }).eq('id', user.id);
        } catch (e) {
          console.warn('TOS update DB error:', e);
        }
      }
    }
    setHasAcceptedTos(true);
  };


  if (publicSharedItem) {
    return (
      <PublicShareView
        sharedItem={publicSharedItem}
        renderMarkdownAndLatexToHtml={renderMarkdownAndLatexToHtml}
        onTryMinerva={() => {
          setPublicSharedItem(null);
          if (typeof window !== 'undefined') {
            window.history.replaceState({}, '', window.location.pathname);
          }
        }}
      />
    );
  }

  if (isAuthInitializing) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-geminiDark text-gray-100">
        <div className="flex flex-col items-center space-y-4">
          <div className="w-16 h-16 flex items-center justify-center animate-pulse">
            <AppLogo className="w-16 h-16" imgClassName="w-16 h-16 object-contain drop-shadow-xl" />
          </div>
          <div className="flex items-center space-x-2 text-sm text-gray-400">
            <RefreshCw size={16} className="animate-spin text-blue-500" />
            <span>{tr('loadingApp')}</span>
          </div>
        </div>
      </div>
    );
  }

  // Landing Page pubblica commerciale per utenti non autenticati
  if (!user && !showAuthScreen) {
    return (
      <LandingPage
        theme={theme}
        toggleTheme={toggleTheme}
        lang={lang}
        onChangeLang={handleChangeLang}
        onOpenAuth={(mode = 'login') => {
          setAuthMode(mode);
          setAuthError('');
          setAuthSuccess('');
          setShowAuthScreen(true);
        }}
        onOpenLegal={(tab = 'terms') => {
          setLegalModalTab(tab);
          setLegalModalOpen(true);
        }}
      />
    );
  }

  // Schermata di Login / Registrazione Supabase
  if (!user) {
    return (
      <div className="flex min-h-screen w-screen items-center justify-center bg-geminiDark text-gray-100 p-4 sm:p-6 selection:bg-blue-600 selection:text-white relative">
        {/* Pulsante ritorno alla Landing Page */}
        <button
          onClick={() => setShowAuthScreen(false)}
          className="absolute top-6 left-6 px-3.5 py-2 rounded-2xl bg-geminiDarkSecondary border border-geminiBorder text-xs font-semibold text-gray-300 hover:text-white hover:bg-geminiHover transition shadow-lg flex items-center gap-1.5"
        >
          <ArrowLeft size={14} /> Torna alla Home
        </button>
        {/* Toggle Tema Notte / Giorno */}
        <button
          onClick={toggleTheme}
          className="absolute top-6 right-6 p-2.5 rounded-2xl bg-geminiDarkSecondary border border-geminiBorder text-gray-400 hover:text-amber-400 hover:bg-geminiHover transition shadow-lg"
          title={theme === 'dark' ? "Passa a Modalità Giorno (Chiaro)" : "Passa a Modalità Notte (Scuro)"}
        >
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>

        <div className="w-full max-w-md bg-geminiDarkSecondary border border-geminiBorder rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6 animate-popup">
          <div className="text-center space-y-2">
            <div className="w-16 h-16 mx-auto flex items-center justify-center">
              <AppLogo className="w-16 h-16" imgClassName="w-16 h-16 object-contain drop-shadow-xl" />
            </div>
            <h1 className="text-2xl font-bold text-gray-100 tracking-tight flex items-center justify-center gap-2">
              Mnemora
            </h1>
            <p className="text-xs text-gray-400">
              {authMode === 'login' && 'Accedi al tuo account per visualizzare i tuoi progetti di studio e le tue lezioni.'}
              {authMode === 'signup' && 'Crea un account gratuito per salvare e sincronizzare i tuoi esami nel cloud.'}
              {authMode === 'reset' && 'Inserisci la tua email per ricevere le istruzioni di recupero password.'}
            </p>
          </div>

          {/* Switcher Tab Accedi / Registrati */}
          {authMode !== 'reset' && (
            <div className="flex bg-geminiDark p-1 rounded-2xl border border-geminiBorder">
              <button
                type="button"
                onClick={() => { setAuthMode('login'); setAuthError(''); setAuthSuccess(''); }}
                className={`flex-1 py-2 text-xs font-semibold rounded-xl transition ${
                  authMode === 'login'
                    ? 'bg-geminiDarkSecondary text-blue-400 shadow-md border border-geminiBorder/60'
                    : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                Accedi
              </button>
              <button
                type="button"
                onClick={() => { setAuthMode('signup'); setAuthError(''); setAuthSuccess(''); }}
                className={`flex-1 py-2 text-xs font-semibold rounded-xl transition ${
                  authMode === 'signup'
                    ? 'bg-geminiDarkSecondary text-blue-400 shadow-md border border-geminiBorder/60'
                    : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                Registrati
              </button>
            </div>
          )}

          {/* Banner Errore / Successo */}
          {authError && (
            <div className="bg-red-500/10 border border-red-500/30 p-3.5 rounded-2xl flex items-center gap-2.5 text-xs text-red-400">
              <AlertTriangle size={16} className="shrink-0" />
              <span>{authError}</span>
            </div>
          )}
          {authSuccess && (
            <div className="bg-emerald-500/10 border border-emerald-500/30 p-3.5 rounded-2xl flex items-center gap-2.5 text-xs text-emerald-400">
              <CheckCircle2 size={16} className="shrink-0" />
              <span>{authSuccess}</span>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleAuthSubmit} className="space-y-4">
            {authMode === 'signup' && (
              <div className="space-y-1.5">
                <label className="block text-[11px] font-semibold text-gray-300 uppercase tracking-wider">
                  Nome Completo
                </label>
                <div className="relative flex items-center">
                  <User size={16} className="absolute left-3.5 text-gray-400" />
                  <input
                    type="text"
                    required
                    value={authFullName}
                    onChange={(e) => setAuthFullName(e.target.value)}
                    placeholder="es. Mario Rossi"
                    className="w-full bg-geminiDark border border-geminiBorder rounded-2xl pl-10 pr-4 py-3 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:border-blue-500 transition"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold text-gray-300 uppercase tracking-wider">
                Email
              </label>
              <div className="relative flex items-center">
                <Mail size={16} className="absolute left-3.5 text-gray-400" />
                <input
                  type="email"
                  required
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="nome@esempio.it"
                  className="w-full bg-geminiDark border border-geminiBorder rounded-2xl pl-10 pr-4 py-3 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:border-blue-500 transition"
                />
              </div>
            </div>

            {authMode !== 'reset' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-semibold text-gray-300 uppercase tracking-wider">
                    Password
                  </label>
                  {authMode === 'login' && (
                    <button
                      type="button"
                      onClick={() => { setAuthMode('reset'); setAuthError(''); setAuthSuccess(''); }}
                      className="text-[11px] text-blue-400 hover:underline"
                    >
                      Password dimenticata?
                    </button>
                  )}
                </div>
                <div className="relative flex items-center">
                  <Lock size={16} className="absolute left-3.5 text-gray-400" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    placeholder="Minimo 6 caratteri"
                    className="w-full bg-geminiDark border border-geminiBorder rounded-2xl pl-10 pr-4 py-3 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:border-blue-500 transition"
                  />
                </div>
              </div>
            )}

            {authMode === 'signup' && (
              <div className="flex items-start gap-2.5 pt-1 text-xs text-gray-400">
                <input
                  type="checkbox"
                  id="signup_tos"
                  checked={signupTosAccepted}
                  onChange={(e) => setSignupTosAccepted(e.target.checked)}
                  className="mt-0.5 rounded border-gray-600 text-blue-600 focus:ring-blue-500 cursor-pointer"
                />
                <label htmlFor="signup_tos" className="cursor-pointer text-[11px] leading-snug">
                  Dichiaro di aver letto e accetto i{' '}
                  <button
                    type="button"
                    onClick={() => { setLegalModalTab('terms'); setLegalModalOpen(true); }}
                    className="text-blue-400 hover:underline font-semibold"
                  >
                    Termini di Servizio
                  </button>{' '}
                  e l'{' '}
                  <button
                    type="button"
                    onClick={() => { setLegalModalTab('privacy'); setLegalModalOpen(true); }}
                    className="text-blue-400 hover:underline font-semibold"
                  >
                    Informativa Privacy & Cookie
                  </button>
                  .
                </label>
              </div>
            )}

            <button
              type="submit"
              disabled={isAuthSubmitting}
              className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-50 text-white font-semibold py-3.5 rounded-2xl shadow-lg shadow-blue-600/25 transition transform active:scale-98 flex items-center justify-center gap-2 text-sm"
            >
              {isAuthSubmitting ? (
                <>
                  <RefreshCw size={16} className="animate-spin" />
                  <span>Elaborazione in corso...</span>
                </>
              ) : (
                <>
                  {authMode === 'login' && (
                    <>
                      <LogIn size={16} />
                      <span>Accedi</span>
                    </>
                  )}
                  {authMode === 'signup' && (
                    <>
                      <Sparkles size={16} />
                      <span>Crea Account Gratuito</span>
                    </>
                  )}
                  {authMode === 'reset' && (
                    <>
                      <Mail size={16} />
                      <span>Invia Link di Recupero</span>
                    </>
                  )}
                </>
              )}
            </button>
          </form>

          {authMode === 'reset' && (
            <div className="text-center pt-2">
              <button
                type="button"
                onClick={() => { setAuthMode('login'); setAuthError(''); setAuthSuccess(''); }}
                className="text-xs text-blue-400 hover:underline font-semibold"
              >
                Torna al Login
              </button>
            </div>
          )}

          <div className="pt-3 border-t border-geminiBorder/40 text-center text-[11px] text-gray-500 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => { setLegalModalTab('terms'); setLegalModalOpen(true); }}
              className="hover:text-gray-300 hover:underline transition"
            >
              Termini di Servizio
            </button>
            <span>•</span>
            <button
              type="button"
              onClick={() => { setLegalModalTab('privacy'); setLegalModalOpen(true); }}
              className="hover:text-gray-300 hover:underline transition"
            >
              Privacy & Cookie Policy (GDPR)
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-geminiDark text-gray-200 relative font-sans">
      
      {/* POPUP FLUTTUANTE AUTOMATICO SU SELEZIONE TESTO */}
      {floatingPopup && (
        <div 
          id="floating-selection-popup"
          className="fixed z-50 transform -translate-x-1/2 -translate-y-full mb-2 bg-geminiDarkSecondary/95 border border-blue-500/80 shadow-2xl rounded-2xl p-1.5 flex items-center gap-1.5 animate-popup text-xs backdrop-blur-md"
          style={{
            left: `${floatingPopup.x}px`,
            top: `${floatingPopup.y}px`,
          }}
        >
          {isRewriting ? (
            <div className="flex items-center gap-2 px-3 py-1 text-xs text-blue-300">
              <RefreshCw size={13} className="animate-spin text-blue-400" />
              <span>Elaborazione in corso...</span>
            </div>
          ) : (
            <>
              <button
                onClick={() => handleRewriteFromPopup('riassumi')}
                className="flex items-center gap-1 px-2.5 py-1.5 hover:bg-blue-600/30 text-gray-200 hover:text-white rounded-xl transition text-xs font-semibold"
                title="Sintetizza la parte selezionata"
              >
                <span>📝 Riassumi</span>
              </button>
              <div className="w-[1px] h-4 bg-geminiBorder" />
              <button
                onClick={() => handleRewriteFromPopup('approfondisci')}
                className="flex items-center gap-1 px-2.5 py-1.5 hover:bg-blue-600/30 text-gray-200 hover:text-white rounded-xl transition text-xs font-semibold"
                title="Aggiungi spiegazioni, formule e dettagli"
              >
                <span>🔍 Approfondisci</span>
              </button>
              <div className="w-[1px] h-4 bg-geminiBorder" />
              <button
                onClick={() => handleRewriteFromPopup('chiaro')}
                className="flex items-center gap-1 px-2.5 py-1.5 hover:bg-blue-600/30 text-gray-200 hover:text-white rounded-xl transition text-xs font-semibold"
                title="Riscrivi in modo più chiaro e semplice"
              >
                <span>💡 Riscrivi meglio</span>
              </button>
            </>
          )}
        </div>
      )}

      {/* OVERLAY CORNER & EDGE HANDLES PER RIDIMENSIONAMENTO TRASCINABILE IMMAGINE */}
      {selectedImageEl && imageBoxRect && (
        <div
          id="image-resize-overlay"
          className="fixed z-40 pointer-events-auto border-2 border-blue-500"
          style={{
            left: `${imageBoxRect.left}px`,
            top: `${imageBoxRect.top}px`,
            width: `${imageBoxRect.width}px`,
            height: `${imageBoxRect.height}px`,
          }}
        >
          {/* Maniglie Angoli */}
          <div 
            onMouseDown={(e) => handleResizeHandleMouseDown(e, 'nw')}
            className="absolute -top-1.5 -left-1.5 w-3.5 h-3.5 bg-white border-2 border-blue-600 rounded-sm cursor-nwse-resize shadow-md hover:scale-125 transition"
            title="Trascina per ridimensionare"
          />
          <div 
            onMouseDown={(e) => handleResizeHandleMouseDown(e, 'ne')}
            className="absolute -top-1.5 -right-1.5 w-3.5 h-3.5 bg-white border-2 border-blue-600 rounded-sm cursor-nesw-resize shadow-md hover:scale-125 transition"
            title="Trascina per ridimensionare"
          />
          <div 
            onMouseDown={(e) => handleResizeHandleMouseDown(e, 'sw')}
            className="absolute -bottom-1.5 -left-1.5 w-3.5 h-3.5 bg-white border-2 border-blue-600 rounded-sm cursor-nesw-resize shadow-md hover:scale-125 transition"
            title="Trascina per ridimensionare"
          />
          <div 
            onMouseDown={(e) => handleResizeHandleMouseDown(e, 'se')}
            className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 bg-white border-2 border-blue-600 rounded-sm cursor-nwse-resize shadow-md hover:scale-125 transition"
            title="Trascina per ridimensionare"
          />

          {/* Maniglie Lati */}
          <div 
            onMouseDown={(e) => handleResizeHandleMouseDown(e, 'n')}
            className="absolute -top-1.5 left-1/2 transform -translate-x-1/2 w-3.5 h-3.5 bg-white border-2 border-blue-600 rounded-sm cursor-ns-resize shadow-md hover:scale-125 transition"
            title="Trascina altezza"
          />
          <div 
            onMouseDown={(e) => handleResizeHandleMouseDown(e, 's')}
            className="absolute -bottom-1.5 left-1/2 transform -translate-x-1/2 w-3.5 h-3.5 bg-white border-2 border-blue-600 rounded-sm cursor-ns-resize shadow-md hover:scale-125 transition"
            title="Trascina altezza"
          />
          <div 
            onMouseDown={(e) => handleResizeHandleMouseDown(e, 'w')}
            className="absolute top-1/2 -left-1.5 transform -translate-y-1/2 w-3.5 h-3.5 bg-white border-2 border-blue-600 rounded-sm cursor-ew-resize shadow-md hover:scale-125 transition"
            title="Trascina larghezza"
          />
          <div 
            onMouseDown={(e) => handleResizeHandleMouseDown(e, 'e')}
            className="absolute top-1/2 -right-1.5 transform -translate-y-1/2 w-3.5 h-3.5 bg-white border-2 border-blue-600 rounded-sm cursor-ew-resize shadow-md hover:scale-125 transition"
            title="Trascina larghezza"
          />
        </div>
      )}

      {/* TOOLBAR CONTESTUALE ALLINEAMENTO & ELIMINA IMMAGINE */}
      {selectedImageEl && imageToolPos && (
        <div
          id="image-editing-toolbar"
          className="fixed z-50 transform -translate-x-1/2 -translate-y-full mb-2 bg-geminiDarkSecondary border border-indigo-500/80 shadow-2xl rounded-2xl p-1.5 flex items-center gap-1.5 animate-popup text-xs backdrop-blur-md"
          style={{
            left: `${imageToolPos.x}px`,
            top: `${imageToolPos.y}px`,
          }}
        >
          <span className="text-[10px] text-gray-400 font-bold px-1">Allinea:</span>
          <button
            onClick={() => handleAlignImage('text-left')}
            className="p-1 hover:bg-geminiHover rounded-lg text-gray-300 hover:text-white transition"
            title="Allinea a sinistra"
          >
            <AlignLeft size={13} />
          </button>
          <button
            onClick={() => handleAlignImage('text-center')}
            className="p-1 hover:bg-geminiHover rounded-lg text-gray-300 hover:text-white transition"
            title="Centra"
          >
            <AlignCenter size={13} />
          </button>
          <button
            onClick={() => handleAlignImage('text-right')}
            className="p-1 hover:bg-geminiHover rounded-lg text-gray-300 hover:text-white transition"
            title="Allinea a destra"
          >
            <AlignRight size={13} />
          </button>

          <div className="w-[1px] h-4 bg-geminiBorder mx-0.5" />

          {/* Preset Dimensioni Rapide */}
          <span className="text-[10px] text-gray-400 font-bold px-0.5">Dim:</span>
          <button
            onClick={() => handleSetImageWidth('50%')}
            className="px-1.5 py-0.5 text-[10px] font-bold text-gray-300 hover:text-white hover:bg-geminiHover rounded transition"
            title="Dimensione Compatta (50%)"
          >
            50%
          </button>
          <button
            onClick={() => handleSetImageWidth('72%')}
            className="px-1.5 py-0.5 text-[10px] font-bold text-blue-400 hover:text-blue-300 hover:bg-blue-500/20 rounded transition"
            title="Dimensione Standard (72%)"
          >
            72%
          </button>
          <button
            onClick={() => handleSetImageWidth('100%')}
            className="px-1.5 py-0.5 text-[10px] font-bold text-gray-300 hover:text-white hover:bg-geminiHover rounded transition"
            title="Larghezza Intera (100%)"
          >
            100%
          </button>

          <div className="w-[1px] h-4 bg-geminiBorder mx-0.5" />

          {/* Tasto Ritaglia */}
          <button
            onClick={handleOpenCropModal}
            className="px-2 py-1 flex items-center gap-1 hover:bg-blue-500/20 text-blue-400 hover:text-blue-300 rounded-lg transition text-[11px] font-bold"
            title="Ritaglia immagine"
          >
            <Crop size={12} />
            <span>Ritaglia</span>
          </button>

          <div className="w-[1px] h-4 bg-geminiBorder mx-0.5" />

          <button
            onClick={handleDeleteImage}
            className="p-1 hover:bg-red-500/20 text-gray-400 hover:text-red-400 rounded-lg transition"
            title="Elimina immagine"
          >
            <Trash2 size={13} />
          </button>
        </div>
      )}

      {/* MODAL DIALOG PER VERIFICA COMPETENZE (5 STEP) */}
      {isQuizModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
          <div className="bg-geminiDarkSecondary border border-geminiBorder w-full max-w-2xl max-h-[90vh] rounded-3xl shadow-2xl flex flex-col overflow-hidden">
            
            <div className="flex items-center justify-between px-6 py-4 border-b border-geminiBorder/60 bg-geminiDarkSecondary shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold">
                  <GraduationCap size={18} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-gray-100">
                    {isSingleLessonQuiz ? `Verifica: ${selectedTopicsForQuiz[0]}` : "Verifica Competenze"}
                  </h3>
                  <p className="text-[11px] text-gray-400">Valutazione didattica e consolidamento della preparazione</p>
                </div>
              </div>
              <button 
                onClick={() => setIsQuizModalOpen(false)}
                className="p-1.5 text-gray-400 hover:text-white hover:bg-geminiHover rounded-xl transition"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              
              {quizStep === 1 && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-bold text-gray-100">1. Scegli le lezioni da verificare</h4>
                      <p className="text-xs text-gray-400 mt-0.5">Seleziona gli argomenti che faranno parte della prova.</p>
                    </div>
                    <button
                      onClick={handleToggleSelectAllTopics}
                      className="px-3 py-1.5 rounded-xl bg-geminiDark hover:bg-geminiHover border border-geminiBorder text-xs text-blue-400 font-semibold transition"
                    >
                      {selectedTopicsForQuiz.length === allProjectTopics.length ? "Deseleziona tutto" : "Seleziona tutto"}
                    </button>
                  </div>

                  <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                    {allProjectTopics.map(topic => {
                      const isChecked = selectedTopicsForQuiz.includes(topic.title);
                      return (
                        <div
                          key={topic.id}
                          onClick={() => handleToggleTopicSelection(topic.title)}
                          className={`p-3 rounded-2xl border cursor-pointer transition flex items-center justify-between ${
                            isChecked 
                              ? 'bg-blue-600/15 border-blue-500 shadow-sm'
                              : 'bg-geminiDark border-geminiBorder text-gray-400 hover:border-gray-500'
                          }`}
                        >
                          <div className="flex items-center gap-3 truncate pr-2">
                            <input 
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {}}
                              className="accent-blue-500 w-4 h-4 rounded"
                            />
                            <div className="truncate">
                              <span className="text-[10px] text-blue-400 font-bold mr-2 uppercase">Giorno {topic.dayNumber}</span>
                              <span className="text-xs font-medium text-gray-200 truncate">{topic.title}</span>
                            </div>
                          </div>
                          {topic.quizScore && (
                            <span className="text-[10px] bg-amber-500/15 text-amber-300 px-2 py-0.5 rounded-md border border-amber-500/20 shrink-0 font-bold">
                              Ultimo voto: {topic.quizScore}/30
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-geminiBorder/60">
                    <span className="text-xs text-gray-400">
                      {selectedTopicsForQuiz.length} di {allProjectTopics.length} argomenti selezionati
                    </span>
                    <button
                      onClick={() => setQuizStep(2)}
                      disabled={selectedTopicsForQuiz.length === 0}
                      className={`flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-bold transition ${
                        selectedTopicsForQuiz.length > 0 
                          ? 'bg-blue-600 hover:bg-blue-500 text-white shadow-md'
                          : 'bg-gray-800 text-gray-500 cursor-not-allowed'
                      }`}
                    >
                      <span>Avanti: Configura Prova</span>
                      <ArrowRight size={14} />
                    </button>
                  </div>
                </div>
              )}

              {quizStep === 2 && (
                <div className="space-y-5">
                  <div>
                    <h4 className="text-sm font-bold text-gray-100">
                      {isSingleLessonQuiz ? "Configura la verifica di questa lezione" : "2. Configura le preferenze della verifica"}
                    </h4>
                    <p className="text-xs text-gray-400 mt-0.5">
                      Argomento/i: <strong>{selectedTopicsForQuiz.length === 1 ? selectedTopicsForQuiz[0] : `${selectedTopicsForQuiz.length} lezioni selezionate`}</strong>
                    </p>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider">
                      Tipologia di domande
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                      {[
                        { id: 'scelta_multipla', label: 'Scelta multipla (4 opzioni)', icon: '🔘' },
                        { id: 'completamento', label: 'Completamenti (parola chiave)', icon: '✍️' },
                        { id: 'accoppiamento', label: 'Accoppiamenti (collega coppie)', icon: '🔗' },
                        { id: 'aperta', label: 'Domande aperte (voto in /30)', icon: '📝' },
                      ].map(type => {
                        const isChecked = quizQuestionTypes.includes(type.id);
                        return (
                          <div
                            key={type.id}
                            onClick={() => handleToggleQuestionType(type.id)}
                            className={`p-3 rounded-2xl border cursor-pointer transition flex items-center gap-2.5 ${
                              isChecked 
                                ? 'bg-indigo-600/20 border-indigo-500 text-white font-medium shadow-sm'
                                : 'bg-geminiDark border-geminiBorder text-gray-400 hover:border-gray-500'
                            }`}
                          >
                            <input 
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {}}
                              className="accent-indigo-500 w-4 h-4 rounded"
                            />
                            <span className="text-xs">{type.icon} {type.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex justify-between items-center text-xs">
                      <span className="font-semibold text-gray-300 uppercase tracking-wider">Numero di domande (Min 3 - Max 80)</span>
                      <span className="font-bold text-amber-400 bg-amber-500/10 px-2.5 py-0.5 rounded-lg border border-amber-500/20 text-sm">
                        {quizNumQuestions} domande
                      </span>
                    </div>
                    <input 
                      type="range"
                      min="3"
                      max="80"
                      step="1"
                      value={quizNumQuestions}
                      onChange={(e) => setQuizNumQuestions(Number(e.target.value))}
                      className="w-full accent-amber-500 h-2 bg-geminiDark rounded-lg cursor-pointer"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider">
                      Grado di difficoltà
                    </label>
                    <div className="grid grid-cols-4 gap-2">
                      {[
                        { id: 'automatico', label: 'Automatico (consigliato)' },
                        { id: 'facile', label: 'Facili' },
                        { id: 'intermedia', label: 'Intermedie' },
                        { id: 'difficile', label: 'Difficili' }
                      ].map(d => (
                        <button
                          key={d.id}
                          onClick={() => setQuizDifficulty(d.id)}
                          className={`p-2.5 rounded-xl border text-[11px] font-semibold transition ${
                            quizDifficulty === d.id 
                              ? 'bg-blue-600/20 border-blue-500 text-blue-200' 
                              : 'bg-geminiDark border-geminiBorder text-gray-400 hover:text-gray-200'
                          }`}
                        >
                          {d.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider">
                      Quando vuoi ricevere il feedback?
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <div
                        onClick={() => setQuizFeedbackMode('immediato')}
                        className={`p-3.5 rounded-2xl border cursor-pointer transition space-y-1 ${
                          quizFeedbackMode === 'immediato'
                            ? 'bg-amber-500/15 border-amber-500 shadow-sm'
                            : 'bg-geminiDark border-geminiBorder text-gray-400'
                        }`}
                      >
                        <div className="text-xs font-bold text-gray-100">
                          ⚡ Subito dopo ogni risposta
                        </div>
                        <p className="text-[10px] text-gray-400 leading-relaxed">
                          Spiegazione didattica immediata dopo ogni quesito.
                        </p>
                      </div>

                      <div
                        onClick={() => setQuizFeedbackMode('finale')}
                        className={`p-3.5 rounded-2xl border cursor-pointer transition space-y-1 ${
                          quizFeedbackMode === 'finale'
                            ? 'bg-amber-500/15 border-amber-500 shadow-sm'
                            : 'bg-geminiDark border-geminiBorder text-gray-400'
                        }`}
                      >
                        <div className="text-xs font-bold text-gray-100">
                          📋 Solo alla fine (Simulazione esame)
                        </div>
                        <p className="text-[10px] text-gray-400 leading-relaxed">
                          Report complessivo con voto al termine della prova.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-4 border-t border-geminiBorder/60">
                    {!isSingleLessonQuiz ? (
                      <button
                        onClick={() => setQuizStep(1)}
                        className="flex items-center gap-1 text-xs text-gray-400 hover:text-white transition"
                      >
                        <ArrowLeft size={14} />
                        <span>Indietro</span>
                      </button>
                    ) : <div />}
                    
                    <button
                      onClick={handleGenerateQuizSession}
                      className="flex items-center gap-2 px-6 py-2.5 rounded-full text-xs font-bold bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white shadow-lg shadow-amber-600/30 transition"
                    >
                      <Sparkles size={14} />
                      <span>Genera Verifica</span>
                    </button>
                  </div>
                </div>
              )}

              {quizStep === 3 && (
                <div className="py-16 text-center space-y-4">
                  <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400 mx-auto animate-bounce">
                    <Sparkles size={28} />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-base font-bold text-gray-100">Formulazione delle domande...</h4>
                    <p className="text-xs text-gray-400 max-w-sm mx-auto">
                      Mnemora sta strutturando {quizNumQuestions} quesiti con terminologia specialistica e chiarezza didattica.
                    </p>
                  </div>
                </div>
              )}

              {quizStep === 4 && currentQuizQ && (
                <div className="space-y-5">
                  
                  <div className="flex items-center justify-between pb-2 border-b border-geminiBorder/40 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-amber-400">Domanda {currentQuestionIndex + 1} di {quizQuestions.length}</span>
                      <span className="text-gray-500">•</span>
                      <span className="text-[11px] bg-geminiDark px-2.5 py-0.5 rounded-md border border-geminiBorder text-gray-300">
                        {currentQuizQ.topicTitle}
                      </span>
                    </div>
                    <span className="text-[10px] text-gray-400 capitalize px-2 py-0.5 rounded bg-geminiDark border border-geminiBorder">
                      {currentQuizQ.type ? currentQuizQ.type.replace('_', ' ') : 'Domanda'}
                    </span>
                  </div>

                  <div className="bg-geminiDark p-4 rounded-2xl border border-geminiBorder">
                    <h4 className="text-sm font-semibold text-gray-100 leading-relaxed">
                      {currentQuizQ.question}
                    </h4>
                  </div>

                  {currentQuizQ.type === 'scelta_multipla' && (
                    <div className="space-y-2">
                      {(currentQuizQ.options || []).map((opt, oIdx) => {
                        const isSelected = userAnswers[currentQuizQ.id] === opt;
                        return (
                          <div
                            key={oIdx}
                            onClick={() => {
                              setUserAnswers(prev => ({ ...prev, [currentQuizQ.id]: opt }));
                            }}
                            className={`p-3.5 rounded-2xl border cursor-pointer transition flex items-center gap-3 ${
                              isSelected 
                                ? 'bg-blue-600/20 border-blue-500 text-white font-medium shadow-sm ring-1 ring-blue-500' 
                                : 'bg-geminiDark border-geminiBorder text-gray-300 hover:border-gray-500'
                            }`}
                          >
                            <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                              isSelected ? 'bg-blue-600 text-white' : 'bg-geminiDarkSecondary text-gray-400 border border-geminiBorder'
                            }`}>
                              {String.fromCharCode(65 + oIdx)}
                            </div>
                            <span className="text-xs leading-relaxed">{opt}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {currentQuizQ.type === 'completamento' && (
                    <div className="space-y-2">
                      <label className="block text-xs font-semibold text-gray-300">Inserisci il termine o concetto mancante:</label>
                      <input 
                        type="text"
                        value={userAnswers[currentQuizQ.id] || ''}
                        onChange={(e) => setUserAnswers(prev => ({ ...prev, [currentQuizQ.id]: e.target.value }))}
                        placeholder="Es. bicarbonato..."
                        className="w-full bg-geminiDark border border-geminiBorder rounded-2xl p-3.5 text-xs text-gray-100 placeholder-gray-500 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  )}

                  {currentQuizQ.type === 'accoppiamento' && (
                    <div className="space-y-3">
                      <label className="block text-xs font-semibold text-gray-300">Associa a ciascun elemento la definizione corretta:</label>
                      {(currentQuizQ.matchingPairs || []).map((pair, pIdx) => {
                        const currentVal = matchingSelections[currentQuizQ.id]?.[pIdx] || '';
                        return (
                          <div key={pIdx} className="p-3 bg-geminiDark rounded-2xl border border-geminiBorder flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <span className="text-xs font-bold text-blue-300">{pair.left}</span>
                            <select
                              value={currentVal}
                              onChange={(e) => {
                                const val = e.target.value;
                                setMatchingSelections(prev => ({
                                  ...prev,
                                  [currentQuizQ.id]: {
                                    ...(prev[currentQuizQ.id] || {}),
                                    [pIdx]: val
                                  }
                                }));
                              }}
                              className="bg-geminiDarkSecondary border border-geminiBorder text-xs text-gray-200 rounded-xl p-2 focus:outline-none"
                            >
                              <option value="">-- Seleziona associazione --</option>
                              {(currentQuizQ.matchingPairs || []).map((p2, i2) => (
                                <option key={i2} value={p2.right}>{p2.right}</option>
                              ))}
                            </select>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {currentQuizQ.type === 'aperta' && (
                    <div className="space-y-2">
                      <div className="flex justify-between items-center">
                        <label className="block text-xs font-semibold text-gray-300">Scrivi la tua risposta argomentativa:</label>
                        <span className="text-[10px] text-amber-400">Valutazione didattica /30</span>
                      </div>
                      <textarea 
                        rows={5}
                        value={userAnswers[currentQuizQ.id] || ''}
                        onChange={(e) => setUserAnswers(prev => ({ ...prev, [currentQuizQ.id]: e.target.value }))}
                        placeholder="Spiega i concetti, i passaggi e i meccanismi..."
                        className="w-full bg-geminiDark border border-geminiBorder rounded-2xl p-3.5 text-xs text-gray-100 placeholder-gray-500 focus:outline-none focus:border-blue-500 leading-relaxed"
                      />
                    </div>
                  )}

                  {quizFeedbackMode === 'immediato' && (
                    <div className="pt-2">
                      {immediateEvaluations[currentQuizQ.id] ? (
                        <div className={`p-4 rounded-2xl border text-xs space-y-2.5 animate-fadeIn ${
                          immediateEvaluations[currentQuizQ.id].score >= 24
                            ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-200'
                            : immediateEvaluations[currentQuizQ.id].score >= 18
                            ? 'bg-blue-950/30 border-blue-500/40 text-blue-200'
                            : immediateEvaluations[currentQuizQ.id].score >= 10
                            ? 'bg-amber-950/30 border-amber-500/40 text-amber-200'
                            : 'bg-red-950/20 border-red-500/30 text-red-200'
                        }`}>
                          <div className="flex items-center justify-between font-bold">
                            <span className="flex items-center gap-1.5">
                              {immediateEvaluations[currentQuizQ.id].score >= 18 
                                ? <CheckCircle size={16} className="text-emerald-400" /> 
                                : <AlertTriangle size={16} className="text-amber-400" />}
                              <span>
                                {immediateEvaluations[currentQuizQ.id].score >= 28 ? "Risposta Eccellente" :
                                 immediateEvaluations[currentQuizQ.id].score >= 24 ? "Concetto Centrato" :
                                 immediateEvaluations[currentQuizQ.id].score >= 18 ? "Risposta Soddisfacente" :
                                 immediateEvaluations[currentQuizQ.id].score >= 10 ? "Risposta Parziale" : "Da Rivedere"}
                              </span>
                            </span>
                            {immediateEvaluations[currentQuizQ.id].score !== undefined && (
                              <span className="bg-geminiDark px-2 py-0.5 rounded border border-geminiBorder font-bold">
                                Voto: {immediateEvaluations[currentQuizQ.id].score}/30
                              </span>
                            )}
                          </div>

                          <p className="leading-relaxed text-gray-200">
                            {immediateEvaluations[currentQuizQ.id].feedback}
                          </p>

                          {immediateEvaluations[currentQuizQ.id].strengths && immediateEvaluations[currentQuizQ.id].strengths.length > 0 && (
                            <div className="text-[11px] text-emerald-300/90 pt-1 border-t border-geminiBorder/40">
                              <strong>Punti individuati bene:</strong> {immediateEvaluations[currentQuizQ.id].strengths.join(', ')}
                            </div>
                          )}

                          {immediateEvaluations[currentQuizQ.id].missedPoints && immediateEvaluations[currentQuizQ.id].missedPoints.length > 0 && (
                            <div className="text-[11px] text-amber-300/90 pt-1 border-t border-geminiBorder/40">
                              <strong>💡 Suggerimenti per completare la risposta:</strong> {immediateEvaluations[currentQuizQ.id].missedPoints.join(', ')}
                            </div>
                          )}
                        </div>
                      ) : (
                        <button
                          onClick={() => handleCheckImmediateAnswer(currentQuizQ)}
                          disabled={isEvaluatingOpen}
                          className="w-full py-2.5 bg-geminiHover hover:bg-geminiBorder border border-geminiBorder text-xs text-blue-300 font-bold rounded-xl transition flex items-center justify-center gap-2"
                        >
                          {isEvaluatingOpen ? <RefreshCw size={14} className="animate-spin" /> : <Check size={14} />}
                          <span>{isEvaluatingOpen ? "Valutazione didattica in corso..." : "Verifica risposta adesso"}</span>
                        </button>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-4 border-t border-geminiBorder/60">
                    <button
                      onClick={() => setCurrentQuestionIndex(prev => Math.max(0, prev - 1))}
                      disabled={currentQuestionIndex === 0}
                      className="px-4 py-2 bg-geminiDark hover:bg-geminiHover disabled:opacity-30 rounded-xl text-xs font-semibold transition"
                    >
                      Precedente
                    </button>

                    {currentQuestionIndex < quizQuestions.length - 1 ? (
                      <button
                        onClick={() => setCurrentQuestionIndex(prev => prev + 1)}
                        className="flex items-center gap-1.5 px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition shadow-md"
                      >
                        <span>Successiva</span>
                        <ChevronRight size={14} />
                      </button>
                    ) : (
                      <button
                        onClick={handleFinishQuiz}
                        className="flex items-center gap-1.5 px-6 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs font-bold transition shadow-lg"
                      >
                        <CheckCircle size={14} />
                        <span>Concludi e Salva Esito</span>
                      </button>
                    )}
                  </div>

                </div>
              )}

              {quizStep === 5 && (
                <div className="space-y-6 text-center py-4">
                  <div className="w-16 h-16 rounded-3xl bg-gradient-to-tr from-amber-500 to-orange-500 flex items-center justify-center text-white mx-auto shadow-xl">
                    <Award size={32} />
                  </div>

                  <div className="space-y-1">
                    <h3 className="text-xl font-bold text-gray-100">Verifica Completata!</h3>
                    <p className="text-xs text-gray-400">I risultati sono stati registrati nel tuo grado di preparazione generale.</p>
                  </div>

                  <div className="grid grid-cols-3 gap-3 max-w-md mx-auto">
                    <div className="bg-geminiDark p-3 rounded-2xl border border-geminiBorder">
                      <div className="text-[10px] uppercase font-bold text-gray-400">Esito</div>
                      <div className="text-lg font-bold text-amber-400">{calculateFinalQuizScore().correct} / {calculateFinalQuizScore().total}</div>
                    </div>
                    <div className="bg-geminiDark p-3 rounded-2xl border border-geminiBorder">
                      <div className="text-[10px] uppercase font-bold text-gray-400">Percentuale</div>
                      <div className="text-lg font-bold text-blue-400">{calculateFinalQuizScore().percentage}%</div>
                    </div>
                    <div className="bg-geminiDark p-3 rounded-2xl border border-geminiBorder">
                      <div className="text-[10px] uppercase font-bold text-gray-400">Voto Medio</div>
                      <div className="text-lg font-bold text-emerald-400">{calculateFinalQuizScore().averageScore}/30</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-center gap-3 pt-4 border-t border-geminiBorder/60">
                    <button
                      onClick={() => setQuizStep(2)}
                      className="px-5 py-2.5 bg-geminiDark hover:bg-geminiHover border border-geminiBorder text-xs text-gray-300 font-bold rounded-xl transition"
                    >
                      Rifai una verifica
                    </button>
                    <button
                      onClick={() => setIsQuizModalOpen(false)}
                      className="px-6 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl transition shadow-md"
                    >
                      Chiudi e Torna allo Studio
                    </button>
                  </div>
                </div>
              )}

            </div>

          </div>
        </div>
      )}

      {/* OVERLAY SIDEBAR */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm transition-opacity duration-300"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* SIDEBAR MENU RAPIDO */}
      <aside 
        className={`fixed inset-y-0 left-0 z-50 flex flex-col w-80 max-w-[85vw] bg-geminiDarkSecondary border-r border-geminiBorder shadow-2xl transition-transform duration-300 ease-in-out overflow-hidden ${
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-3.5 border-b border-geminiBorder/60 space-y-2.5 bg-geminiDarkSecondary shrink-0">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-400">Menu Rapido</span>
            <button 
              onClick={() => setIsSidebarOpen(false)}
              className="p-1.5 text-gray-400 hover:text-white hover:bg-geminiHover rounded-lg transition"
              title="Chiudi menu"
            >
              <X size={18} />
            </button>
          </div>

          <button
            onClick={() => {
              setHomeTab('projects');
              handleNewChat();
            }}
            className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-semibold bg-geminiDark hover:bg-geminiHover text-gray-100 rounded-xl border border-geminiBorder transition"
          >
            <FolderKanban size={14} className="text-indigo-400" />
            <span>Home · Progetti ({savedProjects.length})</span>
          </button>

          <button
            onClick={() => {
              setHomeTab('chats');
              handleNewChat();
            }}
            className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-semibold bg-geminiDark hover:bg-geminiHover text-gray-100 rounded-xl border border-geminiBorder transition"
          >
            <MessageSquare size={14} className="text-blue-400" />
            <span>Home · Chat ({conversations.length})</span>
          </button>

          <button 
            onClick={handleStartWizard}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white rounded-xl shadow-md transition transform active:scale-98"
          >
            <Sparkles size={14} />
            <span>Nuovo Progetto di Studio</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          <div className="space-y-1">
            <div className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider px-3 py-1">
              Progetti Recenti ({savedProjects.length})
            </div>
            {!savedProjects || savedProjects.length === 0 ? (
              <div className="text-xs text-gray-500 px-3 py-3">Nessun progetto creato</div>
            ) : (
              savedProjects.slice(0, 6).map(proj => (
                <div
                  key={proj.id}
                  onClick={() => loadProjectWithFiles(proj)}
                  className={`group flex items-center justify-between px-3 py-2 rounded-xl text-xs cursor-pointer transition ${
                    activeProject?.id === proj.id && (currentView === 'project' || currentView === 'study_plan' || currentView === 'day_detail')
                      ? 'bg-indigo-600/20 text-indigo-300 font-semibold border border-indigo-500/40'
                      : 'text-gray-300 hover:bg-geminiHover/50'
                  }`}
                >
                  <div className="flex items-center gap-2 truncate pr-2">
                    <Target size={13} className="text-indigo-400 shrink-0" />
                    <span className="truncate">{proj.description || 'Progetto di Studio'}</span>
                  </div>
                  <button
                    onClick={(e) => handleDeleteProject(e, proj.id)}
                    className="opacity-0 group-hover:opacity-100 p-1 text-gray-400 hover:text-red-400 transition rounded"
                    title="Elimina progetto"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="space-y-1">
            <div className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider px-3 py-1">
              Chat Recenti ({conversations.length})
            </div>
            {!conversations || conversations.length === 0 ? (
              <div className="text-xs text-gray-500 px-3 py-3">Nessuna chat recente</div>
            ) : (
              conversations.slice(0, 6).map((chat) => (
                <div 
                  key={chat.id}
                  onClick={() => handleSelectChat(chat)}
                  className={`group flex items-center justify-between px-3 py-2 rounded-xl text-xs cursor-pointer transition ${
                    currentChatId === chat.id && currentView === 'chat' && messages.length > 0
                      ? 'bg-geminiHover text-white font-semibold border border-geminiBorder/60' 
                      : 'text-gray-300 hover:bg-geminiHover/50'
                  }`}
                >
                  <div className="flex items-center gap-2 truncate pr-2">
                    <MessageSquare size={13} className="text-gray-400 shrink-0" />
                    <span className="truncate">{chat.title}</span>
                  </div>
                  <button 
                    onClick={(e) => handleDeleteChat(e, chat.id)}
                    className="opacity-0 group-hover:opacity-100 p-1 text-gray-400 hover:text-red-400 rounded transition"
                    title="Elimina chat"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
            {/* ACCOUNT / PROFILO FOOTER */}
      <div className="p-3 border-t border-geminiBorder/60 bg-geminiDarkSecondary shrink-0">
        {user ? (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5 truncate pr-2">
              <div className="w-8 h-8 rounded-full bg-blue-600/30 border border-blue-500/40 flex items-center justify-center text-xs font-bold text-blue-300 shrink-0 uppercase shadow-inner">
                {user.user_metadata?.full_name ? user.user_metadata.full_name[0] : (user.email ? user.email[0] : 'U')}
              </div>
              <div className="truncate">
                <p className="text-xs font-semibold text-gray-200 truncate">{user.user_metadata?.full_name || user.email?.split('@')[0]}</p>
                <p className="text-[10px] text-emerald-400 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                  Cloud attivo
                </p>
              </div>
            </div>
            <button
              onClick={handleSignOut}
              className="p-1.5 text-gray-400 hover:text-red-400 hover:bg-geminiHover rounded-lg transition"
              title="Esci dall'account"
            >
              <LogOut size={16} />
            </button>
          </div>
        ) : (
          <button
            onClick={() => { setIsSidebarOpen(false); setAuthMode('login'); setAuthError(''); setAuthSuccess(''); setIsAuthModalOpen(true); }}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 bg-geminiHover hover:bg-geminiBorder text-gray-200 border border-geminiBorder rounded-xl text-xs font-semibold transition shadow-sm"
          >
            <LogIn size={15} className="text-blue-400" />
            <span>Accedi o Registrati</span>
          </button>
        )}
      </div>
    </aside>

      {/* CONTENUTO PRINCIPALE */}
      <div className="flex-1 flex flex-col h-full w-full relative overflow-hidden">
        
        {/* HEADER FISSO */}
        <header className="flex items-center justify-between gap-2 px-3 sm:px-6 py-2.5 sm:py-3 border-b border-geminiBorder/40 bg-geminiDark z-20 shrink-0">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button 
              onClick={() => setIsSidebarOpen(true)}
              className="p-2 text-gray-300 hover:text-white hover:bg-geminiHover rounded-xl border border-geminiBorder/60 transition flex items-center justify-center shadow-sm shrink-0"
              title="Apri menu laterale"
            >
              <Menu size={19} />
            </button>
            
            <div 
              onClick={() => {
                handleStopSpeaking();
                setLessonMenuOpen(null);
                setCurrentView('chat');
                setHomeTab('projects');
              }}
              className="flex items-center gap-2 cursor-pointer select-none group min-w-0"
              title="Torna alla Home di Mnemora"
            >
              <img 
                src={logoImg} 
                alt="Mnemora" 
                className="w-7 h-7 sm:w-8 sm:h-8 object-contain rounded-lg shadow-sm shrink-0" 
              />
              <span className="font-bold text-base sm:text-lg tracking-tight bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-500 bg-clip-text text-transparent truncate">
                Mnemora
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {/* USER PROFILE / AUTH BUTTON */}
          {user ? (
            <div className="relative">
              <button
                onClick={() => setIsProfileMenuOpen(prev => !prev)}
                className="flex items-center gap-2 bg-geminiDarkSecondary hover:bg-geminiHover border border-geminiBorder px-3 py-1.5 rounded-full cursor-pointer transition shadow-sm"
                title="Opzioni account"
              >
                <div className="w-6 h-6 rounded-full bg-blue-600 flex items-center justify-center text-xs font-bold text-white uppercase shadow-sm">
                  {user.user_metadata?.full_name ? user.user_metadata.full_name[0] : (user.email ? user.email[0] : 'U')}
                </div>
                <span className="text-xs text-gray-200 hidden sm:inline max-w-[120px] truncate font-medium">
                  {user.user_metadata?.full_name || user.email?.split('@')[0]}
                </span>
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" title="Sincronizzazione Cloud attiva"></span>
              </button>

              {isProfileMenuOpen && (
                <div className="absolute right-0 top-11 w-64 bg-geminiDarkSecondary border border-geminiBorder rounded-2xl shadow-2xl p-3 z-50 space-y-2 animate-popup">
                  <div className="px-2 py-1.5 border-b border-geminiBorder/60">
                    <p className="text-xs font-bold text-gray-100 truncate">{user.user_metadata?.full_name || 'Studente'}</p>
                    <p className="text-[11px] text-gray-400 truncate">{user.email}</p>
                    <div className={`flex items-center gap-1.5 mt-2 text-[10px] px-2 py-0.5 rounded-full w-fit font-semibold ${
                      isPro ? 'text-emerald-400 bg-emerald-500/10' : 'text-rose-400 bg-rose-500/10'
                    }`}>
                      <CreditCard size={12} />
                      <span>Piano {currentTierLabel}{isPro ? ' Attivo' : ' · Prova'}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileMenuOpen(false);
                      openBillingWithReason('');
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2.5 my-1 text-xs font-semibold rounded-xl border transition cursor-pointer ${
                      theme === 'light'
                        ? 'bg-rose-50/90 hover:bg-rose-100 text-rose-800 border-rose-200 shadow-sm'
                        : 'bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 border-indigo-500/30'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <CreditCard size={15} className="text-indigo-500 shrink-0" />
                      <span className="font-bold">{isPro ? 'Gestisci Piano' : 'Piani e Upgrade'}</span>
                    </div>
                    <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md ${
                      isPro ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400' : 'bg-indigo-500/20 text-indigo-600 dark:text-indigo-300'
                    }`}>
                      {isPro ? currentTierLabel : 'da 9,99 €'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileMenuOpen(false);
                      setIsSettingsModalOpen(true);
                    }}
                    className={`w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-xl transition ${
                      theme === 'light'
                        ? 'text-slate-700 hover:bg-rose-50'
                        : 'text-gray-200 hover:bg-geminiHover'
                    }`}
                  >
                    <Settings size={14} className="text-indigo-500" />
                    <span>Impostazioni</span>
                  </button>
                  <button
                    onClick={() => { setIsProfileMenuOpen(false); handleSignOut(); }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-red-400 hover:bg-red-500/10 rounded-xl transition"
                  >
                    <LogOut size={14} />
                    <span>Disconnetti</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button
              onClick={() => { setAuthMode('login'); setAuthError(''); setAuthSuccess(''); setIsAuthModalOpen(true); }}
              className="flex items-center gap-1.5 text-xs font-semibold bg-geminiDarkSecondary hover:bg-geminiHover text-gray-200 border border-geminiBorder px-3.5 py-2 rounded-full transition shadow-sm"
            >
              <LogIn size={14} className="text-blue-400" />
              <span>Accedi</span>
            </button>
          )}

          {/* SELETTORE LINGUA (AUTO DA SISTEMA: IT / EN / ES / DE / FR) */}
          <select
            value={lang}
            onChange={(e) => handleChangeLang(e.target.value)}
            aria-label="Language"
            title="Language"
            className={`text-xs font-bold px-2 py-2 rounded-full border transition shadow-sm cursor-pointer outline-none ${
              theme === 'light'
                ? 'bg-rose-50 hover:bg-rose-100 text-rose-900 border-rose-200'
                : 'bg-geminiDarkSecondary hover:bg-geminiHover text-rose-200 border-geminiBorder'
            }`}
          >
            {SUPPORTED_LANGS.map((l) => (
              <option key={l.code} value={l.code}>{l.label}</option>
            ))}
          </select>

          {/* PULSANTE SEMPRE VISIBILE TEMA CHIARO / SCURO */}
          <button
            onClick={toggleTheme}
            title={theme === 'dark' ? tr('lightMode') : tr('darkMode')}
            className={`flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-full border transition shadow-sm ${
              theme === 'light'
                ? 'bg-rose-50 hover:bg-rose-100 text-rose-900 border-rose-200'
                : 'bg-geminiDarkSecondary hover:bg-geminiHover text-rose-200 border-geminiBorder'
            }`}
          >
            {theme === 'dark' ? <Sun size={15} className="text-amber-300" /> : <Moon size={15} className="text-rose-700" />}
            <span className="hidden sm:inline">{theme === 'dark' ? tr('lightMode') : tr('darkMode')}</span>
          </button>

          {currentView !== 'wizard' && (
            <button 
              onClick={handleStartWizard}
              className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-semibold bg-gradient-to-r from-indigo-700 via-indigo-600 to-blue-600 hover:from-indigo-600 hover:to-blue-500 text-white px-3 sm:px-4 py-2 rounded-full shadow-lg shadow-indigo-700/30 transition transform active:scale-95 whitespace-nowrap shrink-0"
            >
              <Sparkles size={15} className="shrink-0" />
              <span className="sm:hidden">{tr('newShort')}</span>
              <span className="hidden sm:inline">{tr('newGuide')}</span>
            </button>
          )}
          </div>
        </header>

        {/* ------------------------------------------------------------- */}
        {/* VISTA 1: WIZARD                                               */}
        {/* ------------------------------------------------------------- */}
        {currentView === 'wizard' && (
          <main className="flex-1 overflow-y-auto px-4 md:px-8 py-6 sm:py-8 max-w-2xl mx-auto w-full flex flex-col justify-center">
            {/* INDICATORE STEPPER 3 PASSI */}
            <div className="mb-5 px-1">
              <div className="flex items-center justify-between gap-2">
                {[
                  { num: 1, label: tr('stepDate') },
                  { num: 2, label: tr('stepMethod') },
                  { num: 3, label: tr('stepSources') }
                ].map((step, idx) => {
                  const isActive = wizardStep === step.num;
                  const isDone = wizardStep > step.num;
                  return (
                    <React.Fragment key={step.num}>
                      <button
                        type="button"
                        onClick={() => {
                          if (step.num < wizardStep) setWizardStep(step.num);
                        }}
                        disabled={step.num > wizardStep}
                        className={`flex items-center gap-2 text-xs font-bold transition ${
                          isActive
                            ? 'text-indigo-600 dark:text-indigo-300'
                            : isDone
                              ? 'text-emerald-600 dark:text-emerald-400 cursor-pointer hover:opacity-80'
                              : 'text-slate-400 dark:text-gray-500 cursor-default'
                        }`}
                      >
                        <span className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-extrabold border transition shrink-0 ${
                          isActive
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm shadow-indigo-600/30'
                            : isDone
                              ? 'bg-emerald-500 text-white border-emerald-500'
                              : theme === 'light'
                                ? 'bg-white border-slate-300 text-slate-400'
                                : 'bg-geminiDarkSecondary border-geminiBorder text-gray-500'
                        }`}>
                          {isDone ? <Check size={12} /> : step.num}
                        </span>
                        <span className="hidden sm:inline">{step.label}</span>
                      </button>
                      {idx < 2 && (
                        <div className={`flex-1 h-0.5 rounded-full transition ${
                          wizardStep > step.num
                            ? 'bg-emerald-500'
                            : theme === 'light'
                              ? 'bg-slate-200'
                              : 'bg-geminiBorder'
                        }`} />
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
              <div className="mt-2 text-center sm:hidden text-[11px] font-bold text-indigo-500">
                {tr('stepOf', { step: wizardStep })} · {wizardStep === 1 ? tr('stepDate') : wizardStep === 2 ? tr('stepMethod') : tr('stepSources')}
              </div>
            </div>
            {wizardStep === 1 && (
              <div className={`border p-6 sm:p-8 rounded-3xl shadow-2xl space-y-6 transition ${
                theme === 'light'
                  ? 'bg-white border-slate-200 shadow-slate-200/50 text-slate-800'
                  : 'bg-geminiDarkSecondary border-geminiBorder text-gray-100'
              }`}>
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-2xl flex items-center justify-center border ${
                    theme === 'light'
                      ? 'bg-blue-50 text-blue-600 border-blue-200'
                      : 'bg-blue-600/20 text-blue-400 border-blue-500/30'
                  }`}>
                    <CalendarIcon size={20} />
                  </div>
                  <div>
                    <h2 className={`text-xl font-bold ${theme === 'light' ? 'text-slate-900' : 'text-gray-100'}`}>Quando hai l'esame?</h2>
                    <p className={`text-xs ${theme === 'light' ? 'text-slate-500' : 'text-gray-400'}`}>Seleziona la data per strutturare il calendario giornaliero.</p>
                  </div>
                </div>

                <div className="space-y-3 pt-2">
                  <label className={`block text-xs font-semibold uppercase tracking-wider ${
                    theme === 'light' ? 'text-slate-700' : 'text-gray-300'
                  }`}>
                    Data dell'appello
                  </label>
                  <input 
                    type="date"
                    value={examDate}
                    onChange={(e) => setExamDate(e.target.value)}
                    min={new Date().toISOString().split('T')[0]}
                    className={`w-full border rounded-2xl px-4 py-3.5 text-base focus:outline-none focus:border-blue-500 transition ${
                      theme === 'light'
                        ? 'bg-slate-50 border-slate-200 text-slate-900 [color-scheme:light]'
                        : 'bg-geminiDark border-geminiBorder text-gray-100 [color-scheme:dark]'
                    }`}
                  />
                  {examDate && (
                    <div className="flex items-center gap-2 text-xs text-blue-400 bg-blue-500/10 px-3.5 py-2 rounded-xl border border-blue-500/20">
                      <Clock size={14} />
                      <span>Mancano <strong>{calculateDaysLeft(examDate)} giorni</strong> al tuo esame.</span>
                    </div>
                  )}
                </div>

                <div className="flex justify-between items-center pt-4 border-t border-geminiBorder/60">
                  <button 
                    onClick={() => setCurrentView('chat')}
                    className="text-xs text-gray-400 hover:text-white transition"
                  >
                    Annulla
                  </button>
                  <button 
                    onClick={() => setWizardStep(2)}
                    disabled={!examDate}
                    className={`flex items-center gap-2 px-6 py-2.5 rounded-full text-sm font-semibold transition ${
                      examDate 
                        ? 'bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-600/30' 
                        : 'bg-gray-800 text-gray-500 cursor-not-allowed'
                    }`}
                  >
                    <span>Avanti</span>
                    <ArrowRight size={16} />
                  </button>
                </div>
              </div>
            )}

            {wizardStep === 2 && (
              <div className={`border p-6 sm:p-8 rounded-3xl shadow-2xl space-y-6 transition ${
                theme === 'light'
                  ? 'bg-white border-slate-200 shadow-slate-200/50 text-slate-800'
                  : 'bg-geminiDarkSecondary border-geminiBorder text-gray-100'
              }`}>
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-2xl flex items-center justify-center border ${
                    theme === 'light'
                      ? 'bg-indigo-50 text-indigo-600 border-indigo-200'
                      : 'bg-indigo-600/20 text-indigo-400 border-indigo-500/30'
                  }`}>
                    <Sliders size={20} />
                  </div>
                  <div>
                    <h2 className={`text-xl font-bold ${theme === 'light' ? 'text-slate-900' : 'text-gray-100'}`}>Obiettivo e Dettagli</h2>
                    <p className={`text-xs ${theme === 'light' ? 'text-slate-500' : 'text-gray-400'}`}>Definisci il livello di padronanza e la tipologia dell'esame.</p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-semibold text-gray-300 uppercase tracking-wider">Quanto vuoi sapere bene la materia?</span>
                    <span className="font-bold text-blue-400 text-sm bg-blue-500/10 px-2.5 py-0.5 rounded-lg border border-blue-500/20">
                      {prepLevel}%
                    </span>
                  </div>
                  <input 
                    type="range" 
                    min="10" 
                    max="100" 
                    step="5"
                    value={prepLevel} 
                    onChange={(e) => setPrepLevel(Number(e.target.value))}
                    className="w-full accent-blue-500 h-2 bg-geminiDark rounded-lg cursor-pointer"
                  />
                  <div className="text-[11px] text-gray-400 italic">
                    {getPrepLabel(prepLevel)}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider">
                    Descrivi brevemente l'esame o l'ordine di studio preferito
                  </label>
                  <textarea 
                    rows={2}
                    value={examDescription}
                    onChange={(e) => setExamDescription(e.target.value)}
                    placeholder="Es. Anatomia Patologica, Fisiologia, Diritto Privato..."
                    className={`w-full border rounded-2xl p-3 text-sm focus:outline-none focus:border-blue-500 transition resize-none ${
                      theme === 'light'
                        ? 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400'
                        : 'bg-geminiDark border-geminiBorder text-gray-100 placeholder-gray-500'
                    }`}
                  />
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider">
                    Tipologia di prova
                  </label>
                  <div className="grid grid-cols-3 gap-2.5">
                    {[
                      { id: 'scritto', label: 'Esame scritto' },
                      { id: 'orale', label: 'Esame orale' },
                      { id: 'scritto_orale', label: 'Scritto + Orale' }
                    ].map(type => (
                      <label 
                        key={type.id}
                        className={`flex items-center gap-2 p-3 rounded-2xl border text-xs cursor-pointer transition ${
                          examType === type.id 
                            ? 'bg-blue-600/20 border-blue-500 text-white font-medium shadow-sm' 
                            : 'bg-geminiDark border-geminiBorder text-gray-400 hover:border-gray-500'
                        }`}
                      >
                        <input 
                          type="radio" 
                          name="examType" 
                          value={type.id}
                          checked={examType === type.id}
                          onChange={() => setExamType(type.id)}
                          className="accent-blue-500"
                        />
                        <span>{type.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider">
                    Stile espositivo
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {[
                      { id: 'automatico', label: 'Automatico (consigliato)' },
                      { id: 'schematico', label: 'Schematico' },
                      { id: 'discorsivo', label: 'Discorsivo' }
                    ].map(style => (
                      <label 
                        key={style.id}
                        className={`flex items-center gap-2 p-3 rounded-2xl border text-xs cursor-pointer transition ${
                          languageStyle === style.id 
                            ? 'bg-indigo-600/20 border-indigo-500 text-white font-medium shadow-sm' 
                            : 'bg-geminiDark border-geminiBorder text-gray-400 hover:border-gray-500'
                        }`}
                      >
                        <input 
                          type="radio" 
                          name="languageStyle" 
                          value={style.id}
                          checked={languageStyle === style.id}
                          onChange={() => setLanguageStyle(style.id)}
                          className="accent-indigo-500"
                        />
                        <span>{style.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="flex justify-between items-center pt-4 border-t border-geminiBorder/60">
                  <button 
                    onClick={() => setWizardStep(1)}
                    className="flex items-center gap-1 text-xs text-gray-400 hover:text-white transition"
                  >
                    <ArrowLeft size={14} />
                    <span>Indietro</span>
                  </button>
                  <button 
                    onClick={() => setWizardStep(3)}
                    className="flex items-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-full text-sm font-semibold transition shadow-lg shadow-blue-600/30"
                  >
                    <span>Avanti</span>
                    <ArrowRight size={16} />
                  </button>
                </div>
              </div>
            )}

            {wizardStep === 3 && (
              <div className={`border p-6 sm:p-8 rounded-3xl shadow-2xl space-y-6 transition ${
                theme === 'light'
                  ? 'bg-white border-slate-200 shadow-slate-200/50 text-slate-800'
                  : 'bg-geminiDarkSecondary border-geminiBorder text-gray-100'
              }`}>
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-2xl flex items-center justify-center border ${
                    theme === 'light'
                      ? 'bg-purple-50 text-purple-600 border-purple-200'
                      : 'bg-purple-600/20 text-purple-400 border-purple-500/30'
                  }`}>
                    <BookOpen size={20} />
                  </div>
                  <div>
                    <h2 className={`text-xl font-bold ${theme === 'light' ? 'text-slate-900' : 'text-gray-100'}`}>Fonti di Studio</h2>
                    <p className={`text-xs ${theme === 'light' ? 'text-slate-500' : 'text-gray-400'}`}>Scegli se usare i tuoi file o cercare online.</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div 
                    onClick={() => setSourceType('my_materials')}
                    className={`p-4 rounded-2xl border cursor-pointer transition flex flex-col justify-between space-y-3 ${
                      sourceType === 'my_materials'
                        ? (theme === 'light' ? 'bg-blue-50/80 border-blue-500 shadow-sm' : 'bg-blue-600/15 border-blue-500 shadow-md')
                        : (theme === 'light' ? 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300' : 'bg-geminiDark border-geminiBorder text-gray-400 hover:border-gray-500')
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                        theme === 'light' ? 'bg-blue-100 text-blue-600' : 'bg-blue-600/20 text-blue-400'
                      }`}>
                        <UploadCloud size={18} />
                      </div>
                      <input 
                        type="radio" 
                        name="sourceType" 
                        checked={sourceType === 'my_materials'}
                        onChange={() => setSourceType('my_materials')}
                        className="accent-blue-500"
                      />
                    </div>
                    <div>
                      <div className={`font-semibold text-sm ${theme === 'light' ? 'text-slate-900' : 'text-gray-100'}`}>Usa il mio materiale</div>
                      <div className={`text-[11px] mt-0.5 ${theme === 'light' ? 'text-slate-500' : 'text-gray-400'}`}>Carica PDF, Word, PPTX o appunti.</div>
                    </div>
                  </div>

                  <div 
                    onClick={() => setSourceType('search_online')}
                    className={`p-4 rounded-2xl border cursor-pointer transition flex flex-col justify-between space-y-3 ${
                      sourceType === 'search_online'
                        ? (theme === 'light' ? 'bg-indigo-50/80 border-indigo-500 shadow-sm' : 'bg-indigo-600/15 border-indigo-500 shadow-md')
                        : (theme === 'light' ? 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300' : 'bg-geminiDark border-geminiBorder text-gray-400 hover:border-gray-500')
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                        theme === 'light' ? 'bg-indigo-100 text-indigo-600' : 'bg-indigo-600/20 text-indigo-400'
                      }`}>
                        <Globe size={18} />
                      </div>
                      <input 
                        type="radio" 
                        name="sourceType" 
                        checked={sourceType === 'search_online'}
                        onChange={() => setSourceType('search_online')}
                        className="accent-indigo-500"
                      />
                    </div>
                    <div>
                      <div className={`font-semibold text-sm ${theme === 'light' ? 'text-slate-900' : 'text-gray-100'}`}>Cerca online</div>
                      <div className={`text-[11px] mt-0.5 ${theme === 'light' ? 'text-slate-500' : 'text-gray-400'}`}>Mnemora strutturerà il programma accademico completo senza file.</div>
                    </div>
                  </div>
                </div>

                {sourceType === 'my_materials' ? (
                  <div className={`space-y-3 pt-2 p-4 rounded-2xl border transition ${
                    theme === 'light' ? 'bg-slate-50 border-slate-200' : 'bg-geminiDark/60 border-geminiBorder/70'
                  }`}>
                    <div className="flex items-center justify-between">
                      <label className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 ${
                        theme === 'light' ? 'text-slate-800' : 'text-gray-300'
                      }`}>
                        <FileText size={14} className="text-blue-500" />
                        <span>Carica i tuoi documenti</span>
                      </label>
                      <span className="text-[11px] text-blue-500 font-bold">
                        {totalFilesReady} di {totalFilesSelected} pronti
                      </span>
                    </div>

                    <input 
                      type="file" 
                      ref={wizardFileInputRef}
                      multiple
                      onChange={handleWizardFilesChange}
                      accept=".pdf,.txt,.doc,.docx,.ppt,.pptx,image/*"
                      className="hidden"
                    />

                    <div 
                      onClick={() => wizardFileInputRef.current?.click()}
                      className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition group shadow-sm ${
                        theme === 'light'
                          ? 'bg-white border-blue-200 hover:bg-blue-50/60 hover:border-blue-400'
                          : 'bg-geminiDarkSecondary/40 border-geminiBorder hover:border-blue-500 hover:bg-geminiDarkSecondary'
                      }`}
                    >
                      <UploadCloud size={28} className="mx-auto text-blue-500 mb-2 group-hover:scale-110 transition" />
                      <div className={`text-xs font-bold ${theme === 'light' ? 'text-slate-800' : 'text-gray-200'}`}>
                        Seleziona i tuoi file (PDF, Word, Slide, TXT)
                      </div>
                      <div className={`text-[11px] mt-0.5 ${theme === 'light' ? 'text-slate-500' : 'text-gray-400'}`}>
                        Lettura istantanea ed esaustiva di tutti i capitoli
                      </div>
                    </div>

                    {isAnyFileExtracting && (
                      <div className="flex items-center justify-center gap-2 p-3 bg-blue-500/10 border border-blue-500/20 rounded-xl text-xs text-blue-300 animate-pulse">
                        <RefreshCw size={14} className="animate-spin text-blue-400" />
                        <span>Estrazione testo in corso per {extractingCount} file...</span>
                      </div>
                    )}

                    {wizardUploadedFiles.length > 0 && (
                      <div className="max-h-52 overflow-y-auto space-y-2 pr-1">
                        {wizardUploadedFiles.map(file => (
                          <div 
                            key={file.id}
                            className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs transition ${
                              file.status === 'ready' && file.wordsCount > 0
                                ? 'bg-geminiDarkSecondary border-emerald-500/30 text-gray-200'
                                : file.status === 'extracting'
                                ? 'bg-geminiDarkSecondary/80 border-blue-500/40 text-blue-200'
                                : 'bg-geminiDarkSecondary border-amber-500/40 text-amber-200'
                            }`}
                          >
                            <div className="flex items-center gap-3 truncate pr-2">
                              {file.status === 'ready' && file.wordsCount > 0 ? (
                                <div className="w-6 h-6 rounded-lg bg-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
                                  <Check size={14} />
                                </div>
                              ) : file.status === 'extracting' ? (
                                <RefreshCw size={15} className="animate-spin text-blue-400 shrink-0" />
                              ) : (
                                <AlertTriangle size={15} className="text-amber-400 shrink-0" />
                              )}

                              <div className="truncate">
                                <div className="font-semibold truncate text-gray-100">{file.name}</div>
                                <div className="text-[10px] text-gray-400 flex items-center gap-1.5 mt-0.5">
                                  <span>{file.size}</span>
                                  {file.status === 'ready' && file.wordsCount > 0 && (
                                    <>
                                      <span>•</span>
                                      <span className="text-emerald-400 font-bold">{file.wordsCount.toLocaleString()} parole</span>
                                      {file.pagesCount > 1 && <span>({file.pagesCount} pag.)</span>}
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>

                            <button 
                              onClick={() => handleRemoveWizardFile(file.id)}
                              className="p-1 text-gray-400 hover:text-red-400 transition shrink-0 ml-2"
                              title="Rimuovi file"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 text-xs text-indigo-200 space-y-2">
                    <div className="flex items-center gap-2 font-bold text-indigo-300">
                      <Globe size={16} />
                      <span>Ricerca e Strutturazione Online Attiva</span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-indigo-200/80">
                      Mnemora costruirà il piano di studio basandosi sui programmi accademici per <strong>"{examDescription || 'la materia scelta'}"</strong> senza richiedere file.
                    </p>
                  </div>
                )}

                <div className={`flex justify-between items-center pt-4 border-t ${
                  theme === 'light' ? 'border-slate-200' : 'border-geminiBorder/60'
                }`}>
                  <button 
                    onClick={() => setWizardStep(2)}
                    className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl border transition ${
                      theme === 'light'
                        ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                        : 'bg-geminiDark hover:bg-geminiHover text-gray-300 border-geminiBorder'
                    }`}
                  >
                    <ArrowLeft size={14} />
                    <span>Indietro</span>
                  </button>

                  <button 
                    onClick={handleFinalizeGuide}
                    disabled={sourceType === 'my_materials' && (isAnyFileExtracting || totalFilesReady === 0 || totalFilesSelected === 0)}
                    className={`flex items-center gap-2 px-6 py-2.5 rounded-2xl text-sm font-bold transition shadow-lg ${
                      sourceType === 'my_materials' && (isAnyFileExtracting || totalFilesReady === 0 || totalFilesSelected === 0)
                        ? (theme === 'light' ? 'bg-slate-200 text-slate-400 border border-slate-200 cursor-not-allowed' : 'bg-gray-800 text-gray-500 cursor-not-allowed border border-gray-700')
                        : 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-blue-600/30 active:scale-98 cursor-pointer'
                    }`}
                  >
                    <Sparkles size={16} />
                    <span>Genera Guida e Piano</span>
                  </button>
                </div>
              </div>
            )}

            {wizardStep === 4 && (
              <div className={`border p-8 sm:p-12 rounded-3xl shadow-2xl text-center space-y-6 max-w-md mx-auto w-full transition ${
                theme === 'light'
                  ? 'bg-white border-slate-200 shadow-slate-200/50 text-slate-800'
                  : 'bg-geminiDarkSecondary border-geminiBorder text-gray-100'
              }`}>
                <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
                  <div className="w-20 h-20 rounded-full border-4 border-blue-500/20 border-t-blue-500 animate-spin absolute" />
                  <ShieldCheck size={32} className="text-blue-500" />
                </div>

                <div className="space-y-2">
                  <h3 className={`text-xl font-bold ${theme === 'light' ? 'text-slate-900' : 'text-gray-100'}`}>Generazione del Piano</h3>
                  <p className={`text-xs h-6 transition-all ${theme === 'light' ? 'text-slate-500' : 'text-gray-400'}`}>{loadingStatusText}</p>
                </div>

                <div className="space-y-2">
                  <div className={`w-full h-3 rounded-full overflow-hidden border ${
                    theme === 'light' ? 'bg-slate-100 border-slate-200' : 'bg-geminiDark border-geminiBorder'
                  }`}>
                    <div 
                      className="bg-gradient-to-r from-blue-600 via-indigo-500 to-purple-500 h-full rounded-full transition-all duration-200"
                      style={{ width: `${loadingProgress}%` }}
                    />
                  </div>
                  <div className="text-xs font-bold text-blue-500">{loadingProgress}%</div>
                </div>
              </div>
            )}

          </main>
        )}

        {/* ------------------------------------------------------------- */}
        {/* VISTA MAPPE CONCETTUALI INTERATTIVE (ALGOR+)                  */}
        {/* ------------------------------------------------------------- */}
        {currentView === 'concept_maps' && activeProject && (
          <main className={`flex-1 overflow-y-auto px-4 md:px-8 py-6 max-w-6xl mx-auto w-full space-y-5 transition ${theme === 'light' ? 'text-slate-800' : 'text-gray-200'}`}>
            <div className="flex items-center justify-between pb-2 border-b border-geminiBorder/40">
              <button
                onClick={() => setCurrentView('project')}
                className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-white transition"
              >
                <ArrowLeft size={14} />
                <span>Torna al Progetto</span>
              </button>
              <button
                onClick={() => openBillingWithReason('')}
                className="text-xs bg-blue-600/15 hover:bg-blue-600/25 text-blue-400 border border-blue-500/30 px-3 py-1.5 rounded-full flex items-center gap-1.5 font-semibold transition"
              >
                <Zap size={13} />
                <span>{isPro ? `Piano ${currentTierLabel}` : 'Piano Free · Upgrade'}</span>
              </button>
            </div>
            <ConceptMapView
              theme={theme}
              activeProject={activeProject}
              defaultTopicTitle={currentSelectedTopic?.title || activeProject?.description || ''}
              defaultLessonContent={currentSelectedTopic?.lesson || ''}
              maps={activeProject?.conceptMaps || []}
              onSaveMaps={handleSaveConceptMaps}
              onQuotaExceeded={(msg) => openBillingWithReason(msg)}
            />
          </main>
        )}

        {/* ------------------------------------------------------------- */}
        {/* VISTA 2: PAGINA PROGETTO CON "GRADO DI PREPARAZIONE GENERALE" */}
        {/* ------------------------------------------------------------- */}
        {currentView === 'project' && activeProject && (
          <main className={`flex-1 overflow-y-auto px-4 md:px-8 py-6 max-w-5xl mx-auto w-full space-y-6 transition ${theme === 'light' ? 'text-slate-800' : 'text-gray-200'}`}>

            
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-geminiBorder/40">
              <button 
                onClick={() => {
                  setHomeTab('projects');
                  setCurrentView('chat');
                }}
                className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl border transition ${
                  theme === 'light'
                    ? 'bg-white hover:bg-rose-50 text-slate-700 border-rose-200'
                    : 'bg-geminiDarkSecondary hover:bg-geminiHover text-gray-300 border-geminiBorder'
                }`}
              >
                <ArrowLeft size={14} />
                <span>{tr('backHome')}</span>
              </button>
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-gray-400">
                <span>{(activeProject?.schedule || []).length} {tr('daysUnit')}</span>
                <span>•</span>
                <span>{calculateGlobalProgress().completed}/{calculateGlobalProgress().total} {tr('lessonsUnit')}</span>
              </div>
            </div>

            {/* CARD PRINCIPALE ESAME */}
            <div className={`border p-6 sm:p-8 rounded-3xl shadow-xl space-y-4 transition ${
              theme === 'light'
                ? 'bg-gradient-to-br from-white via-blue-50/30 to-indigo-50/40 border-slate-200 shadow-slate-200/50 text-slate-800'
                : 'bg-gradient-to-br from-geminiDarkSecondary via-geminiDarkSecondary to-blue-950/20 border-geminiBorder text-gray-100'
            }`}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-semibold uppercase tracking-wider ${
                      theme === 'light' ? 'text-blue-600' : 'text-blue-400'
                    }`}>Progetto di Studio</span>
                    <span className="text-gray-500">•</span>
                    <span className="text-xs text-gray-400">
                      Creato il {activeProject?.createdAt ? new Date(activeProject.createdAt).toLocaleDateString('it-IT') : new Date().toLocaleDateString('it-IT')}
                    </span>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-gray-100">
                    {activeProject?.description || 'Esame di Studio'}
                  </h1>
                </div>

                <div className="bg-geminiDark border border-geminiBorder px-4 py-2.5 rounded-2xl text-center shadow-md">
                  <div className="text-[10px] uppercase font-bold text-gray-400 tracking-wider">Mancano</div>
                  <div className="text-xl font-extrabold text-blue-400">
                    {calculateDaysLeft(activeProject?.examDate)} <span className="text-xs font-normal text-gray-300">giorni</span>
                  </div>
                  <div className="text-[10px] text-gray-500">
                    {activeProject?.examDate ? new Date(activeProject.examDate).toLocaleDateString('it-IT') : ''}
                  </div>
                </div>
              </div>

              {/* WIDGET GRADO DI PREPARAZIONE GENERALE */}
              <div className={`mt-4 p-4 rounded-2xl border space-y-2.5 transition ${
                theme === 'light'
                  ? 'bg-white border-blue-200 shadow-sm'
                  : 'bg-geminiDark/80 border-blue-500/30 shadow-inner'
              }`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Activity className={theme === 'light' ? 'text-blue-600' : 'text-blue-400'} size={18} />
                    <span className={`text-xs font-bold uppercase tracking-wider ${theme === 'light' ? 'text-slate-900' : 'text-gray-100'}`}>
                      Grado di Preparazione Generale:
                    </span>
                    <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-lg border ${
                      theme === 'light'
                        ? 'text-blue-700 bg-blue-50 border-blue-200'
                        : 'text-blue-300 bg-blue-500/20 border-blue-500/30'
                    }`}>
                      {readiness.label}
                    </span>
                  </div>
                  <span className="text-base font-extrabold text-blue-500">
                    {readiness.percentage}%
                  </span>
                </div>

                <div className={`w-full h-2.5 rounded-full overflow-hidden border ${
                  theme === 'light' ? 'bg-slate-100 border-slate-200' : 'bg-geminiDarkSecondary border-geminiBorder/60'
                }`}>
                  <div 
                    className="bg-gradient-to-r from-blue-600 via-indigo-500 to-emerald-400 h-full rounded-full transition-all duration-500"
                    style={{ width: `${readiness.percentage}%` }}
                  />
                </div>

                <div className={`flex flex-wrap items-center justify-between text-[11px] pt-0.5 ${
                  theme === 'light' ? 'text-slate-600' : 'text-gray-400'
                }`}>
                  <span>📖 Lezioni studiate: <strong className={theme === 'light' ? 'text-slate-900' : 'text-gray-200'}>{calculateGlobalProgress().completed}/{calculateGlobalProgress().total}</strong> ({calculateGlobalProgress().percent}%)</span>
                  <span>🏆 Verifiche svolte: <strong className={theme === 'light' ? 'text-slate-900' : 'text-gray-200'}>{readiness.testsCount}</strong> {readiness.testsCount > 0 && `(Media voto: ${readiness.averageQuizScore}/30)`}</span>
                </div>
              </div>
            </div>

            {/* GRIGLIA 3 SEZIONI */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              
              <div className="bg-geminiDarkSecondary border border-geminiBorder p-6 rounded-3xl shadow-sm space-y-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between border-b border-geminiBorder/60 pb-3">
                    <div className="flex items-center gap-2 font-bold text-sm text-gray-100">
                      <FileText size={16} className="text-blue-400" />
                      <span>Fonti e Materiali</span>
                    </div>
                    <span className="text-[11px] text-gray-400">
                      {activeProject?.sourceType === 'my_materials' ? `${activeProject?.files?.length || 0} file` : 'Online'}
                    </span>
                  </div>

                  {activeProject?.sourceType === 'my_materials' ? (
                    <div className="space-y-2 mt-3 max-h-40 overflow-y-auto pr-1">
                      {(activeProject?.files || []).map((f, i) => (
                        <div key={f.id || i} className="flex items-center justify-between p-2 rounded-xl bg-geminiDark border border-geminiBorder text-xs">
                          <div className="flex items-center gap-2 truncate">
                            <FileCheck size={13} className="text-emerald-400 shrink-0" />
                            <span className="font-medium truncate text-[11px]">{f.name}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-indigo-300 mt-3 leading-relaxed">
                      Programma didattico strutturato sulla ricerca accademica online.
                    </p>
                  )}
                </div>

                <div className="pt-2 text-[11px] text-gray-500">
                  Fonti indicizzate e pronte
                </div>
              </div>

              <div className="bg-geminiDarkSecondary border border-geminiBorder p-6 rounded-3xl shadow-sm space-y-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 font-bold text-sm text-gray-100 border-b border-geminiBorder/60 pb-3">
                    <Sparkles size={16} className="text-indigo-400" />
                    <span>Piano Didattico</span>
                  </div>
                  <p className="text-xs text-gray-400 mt-3 leading-relaxed">
                    Accedi alle lezioni giornaliere per studiare e personalizzare gli appunti con il Tutor.
                  </p>
                  
                  <div className="mt-3 p-2.5 bg-geminiDark rounded-xl border border-geminiBorder flex items-center justify-between text-xs">
                    <span className="text-gray-400 text-[11px]">Avanzamento:</span>
                    <span className="font-bold text-emerald-400 text-[11px]">
                      {calculateGlobalProgress().completed} / {calculateGlobalProgress().total} ({calculateGlobalProgress().percent}%)
                    </span>
                  </div>
                </div>

                <button 
                  onClick={() => setCurrentView('study_plan')}
                  className="w-full flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-semibold shadow-md transition transform active:scale-98"
                >
                  <Sparkles size={13} />
                  <span>Avvia studio Tutor</span>
                  <ArrowRight size={13} />
                </button>
              </div>

              <div className="bg-geminiDarkSecondary border border-amber-500/30 p-6 rounded-3xl shadow-lg space-y-4 flex flex-col justify-between bg-gradient-to-b from-geminiDarkSecondary to-amber-950/10">
                <div>
                  <div className="flex items-center justify-between border-b border-geminiBorder/60 pb-3">
                    <div className="flex items-center gap-2 font-bold text-sm text-gray-100">
                      <GraduationCap size={18} className="text-amber-400" />
                      <span>Verifica Competenze</span>
                    </div>
                    <span className="text-[10px] bg-amber-500/15 text-amber-300 font-bold px-2 py-0.5 rounded-md border border-amber-500/20">
                      Prova Esame
                    </span>
                  </div>
                  <p className="text-xs text-gray-400 mt-3 leading-relaxed">
                    Avvia una prova su tutte le lezioni o su temi scelti con feedback costruttivo e valutazione modulare in /30.
                  </p>
                </div>

                <button 
                  onClick={handleOpenGeneralQuizModal}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-gradient-to-r from-amber-600 via-orange-600 to-amber-600 hover:from-amber-500 hover:to-orange-500 text-white text-xs font-bold shadow-lg shadow-amber-600/30 transition transform active:scale-98"
                >
                  <CheckCircle2 size={15} />
                  <span>Verifica</span>
                  <ArrowRight size={14} />
                </button>
              </div>

            </div>

            {/* STRUMENTI AI DEL CORSO (GRIGLIA CHIARA E AUTO-ESPLICATIVA) */}
            <section className="space-y-3 pb-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-600 dark:text-gray-300">
                    {tr('courseToolsTitle')}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-gray-400">
                    {tr('courseToolsSub')}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => setIsOralExamOpen(true)}
                  className={`group text-left p-4 rounded-2xl border transition hover:-translate-y-0.5 flex items-start gap-3 ${
                    theme === 'light'
                      ? 'bg-white border-rose-200/80 hover:border-indigo-400 shadow-sm hover:shadow-md'
                      : 'bg-geminiDarkSecondary border-geminiBorder hover:border-indigo-500/60'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-indigo-500/15 text-indigo-500 group-hover:bg-indigo-600 group-hover:text-white flex items-center justify-center shrink-0 transition">
                    <GraduationCap size={19} />
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-xs sm:text-sm text-slate-900 dark:text-gray-100">{tr('toolOralTitle')}</div>
                    <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5 leading-snug">
                      {tr('toolOralDesc')}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setCurrentView('concept_maps')}
                  className={`group text-left p-4 rounded-2xl border transition hover:-translate-y-0.5 flex items-start gap-3 ${
                    theme === 'light'
                      ? 'bg-white border-rose-200/80 hover:border-emerald-400 shadow-sm hover:shadow-md'
                      : 'bg-geminiDarkSecondary border-geminiBorder hover:border-emerald-500/60'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-500 group-hover:bg-emerald-600 group-hover:text-white flex items-center justify-center shrink-0 transition">
                    <Network size={19} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-xs sm:text-sm text-slate-900 dark:text-gray-100">{tr('toolMapsTitle')}</span>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                        {(activeProject?.conceptMaps || []).length}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5 leading-snug">
                      {tr('toolMapsDesc')}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setIsLectureRecorderOpen(true)}
                  className={`group text-left p-4 rounded-2xl border transition hover:-translate-y-0.5 flex items-start gap-3 ${
                    theme === 'light'
                      ? 'bg-white border-rose-200/80 hover:border-rose-400 shadow-sm hover:shadow-md'
                      : 'bg-geminiDarkSecondary border-geminiBorder hover:border-rose-500/60'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-rose-500 group-hover:bg-rose-600 group-hover:text-white flex items-center justify-center shrink-0 transition">
                    <FileAudio size={19} />
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-xs sm:text-sm text-slate-900 dark:text-gray-100">{tr('toolRecordTitle')}</div>
                    <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5 leading-snug">
                      {tr('toolRecordDesc')}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setIsErrorBankOpen(true)}
                  className={`group text-left p-4 rounded-2xl border transition hover:-translate-y-0.5 flex items-start gap-3 ${
                    theme === 'light'
                      ? 'bg-white border-rose-200/80 hover:border-amber-400 shadow-sm hover:shadow-md'
                      : 'bg-geminiDarkSecondary border-geminiBorder hover:border-amber-500/60'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-500 group-hover:bg-amber-600 group-hover:text-white flex items-center justify-center shrink-0 transition">
                    <AlertTriangle size={19} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-xs sm:text-sm text-slate-900 dark:text-gray-100">{tr('toolErrorsTitle')}</span>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-300">
                        {(activeProject?.errorBank || []).length}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5 leading-snug">
                      {tr('toolErrorsDesc')}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setIsGlossaryOpen(true)}
                  className={`group text-left p-4 rounded-2xl border transition hover:-translate-y-0.5 flex items-start gap-3 ${
                    theme === 'light'
                      ? 'bg-white border-rose-200/80 hover:border-indigo-400 shadow-sm hover:shadow-md'
                      : 'bg-geminiDarkSecondary border-geminiBorder hover:border-indigo-500/60'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-purple-500/15 text-purple-500 group-hover:bg-purple-600 group-hover:text-white flex items-center justify-center shrink-0 transition">
                    <BookMarked size={19} />
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-xs sm:text-sm text-slate-900 dark:text-gray-100">{tr('toolGlossaryTitle')}</div>
                    <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5 leading-snug">
                      {tr('toolGlossaryDesc')}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadFullCoursePDF}
                  className={`group text-left p-4 rounded-2xl border transition hover:-translate-y-0.5 flex items-start gap-3 ${
                    theme === 'light'
                      ? 'bg-white border-rose-200/80 hover:border-blue-400 shadow-sm hover:shadow-md'
                      : 'bg-geminiDarkSecondary border-geminiBorder hover:border-blue-500/60'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-blue-500/15 text-blue-500 group-hover:bg-blue-600 group-hover:text-white flex items-center justify-center shrink-0 transition">
                    <Download size={19} />
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-xs sm:text-sm text-slate-900 dark:text-gray-100">{tr('toolPdfTitle')}</div>
                    <p className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5 leading-snug">
                      {tr('toolPdfDesc')}
                    </p>
                  </div>
                </button>
              </div>
            </section>

          </main>
        )}

        {/* ------------------------------------------------------------- */}
        {/* VISTA 3: PIANO DI STUDIO GIORNALIERO                          */}
        {/* ------------------------------------------------------------- */}
        {currentView === 'study_plan' && activeProject && (
          <main className="flex-1 overflow-y-auto px-4 md:px-8 py-6 max-w-4xl mx-auto w-full space-y-6">
            
            <div className="flex items-center justify-between pb-2 border-b border-geminiBorder/40">
              <button 
                onClick={() => setCurrentView('project')}
                className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-white transition"
              >
                <ArrowLeft size={14} />
                <span>Torna al Progetto</span>
              </button>
              
              <div className="text-xs text-gray-400">
                Materia: <strong className="text-gray-200">{activeProject?.description}</strong>
              </div>
            </div>

            <div className="bg-geminiDarkSecondary border border-geminiBorder p-6 rounded-3xl shadow-lg flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-gray-100 flex items-center gap-2">
                  <BookMarked className="text-blue-400" size={22} />
                  <span>Programma Giornaliero di Studio</span>
                </h2>
                <p className="text-xs text-gray-400 mt-1">
                  Seleziona una giornata per consultare, personalizzare o verificare lezioni.
                </p>
              </div>

              <div className="flex items-center gap-3 flex-wrap">
                <div className="bg-geminiDark px-4 py-2.5 rounded-2xl border border-geminiBorder text-center">
                  <div className="text-[10px] text-gray-400 uppercase font-bold">Giorni Totali</div>
                  <div className="text-lg font-bold text-blue-400">{activeProject?.schedule?.length || 0}</div>
                </div>
                <div className="bg-geminiDark px-4 py-2.5 rounded-2xl border border-geminiBorder text-center">
                  <div className="text-[10px] text-gray-400 uppercase font-bold">Completamento</div>
                  <div className="text-lg font-bold text-emerald-400">{calculateGlobalProgress().percent}%</div>
                </div>
                {(activeProject?.schedule || []).length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const schedule = activeProject?.schedule || [];
                      const nextDay = schedule.find(d => (d.topics || []).some(t => !t.completed)) || schedule[0];
                      const nextTopic = (nextDay?.topics || []).find(t => !t.completed) || nextDay?.topics?.[0];
                      if (!nextDay) return;
                      setSelectedDayNumber(nextDay.dayNumber);
                      setSelectedTopicId(nextTopic?.id || null);
                      setLessonChatMessages([]);
                      setFloatingPopup(null);
                      setSelectedImageEl(null);
                      setImageBoxRect(null);
                      setPreviousLessonBackup(null);
                      lastLoadedTopicIdRef.current = null;
                      setCurrentView('day_detail');
                    }}
                    className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white text-xs font-bold shadow-md shadow-indigo-600/25 transition"
                  >
                    <Sparkles size={14} />
                    <span>{tr('resumeStudy')}</span>
                    <ArrowRight size={14} />
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-3.5 pb-12">
              {(activeProject?.schedule || []).map(day => {
                const dayCompletedTopics = (day.topics || []).filter(t => t.completed).length;
                const isDayAllDone = dayCompletedTopics === (day.topics?.length || 0) && (day.topics?.length || 0) > 0;

                return (
                  <div 
                    key={day.dayNumber}
                    onClick={() => {
                      setSelectedDayNumber(day.dayNumber);
                      setSelectedTopicId(day.topics?.[0]?.id || null);
                      setLessonChatMessages([]);
                      setFloatingPopup(null);
                      setSelectedImageEl(null);
                      setImageBoxRect(null);
                      setPreviousLessonBackup(null);
                      lastLoadedTopicIdRef.current = null;
                      setCurrentView('day_detail');
                    }}
                    className={`p-4 sm:p-5 rounded-2xl border cursor-pointer transition flex items-center justify-between group ${
                      isDayAllDone 
                        ? 'bg-emerald-950/20 border-emerald-500/40 hover:border-emerald-500'
                        : 'bg-geminiDarkSecondary border-geminiBorder hover:border-blue-500 hover:bg-geminiDarkSecondary/90'
                    }`}
                  >
                    <div className="flex items-center gap-4">
                      <div className={`w-11 h-11 rounded-2xl flex items-center justify-center font-bold text-sm shrink-0 ${
                        isDayAllDone 
                          ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/20' 
                          : 'bg-geminiDark border border-geminiBorder text-blue-400 group-hover:border-blue-500'
                      }`}>
                        {isDayAllDone ? <CheckCircle2 size={20} /> : `G${day.dayNumber}`}
                      </div>

                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-semibold text-blue-400 uppercase tracking-wider">{day.date}</span>
                          <span className="text-gray-500">•</span>
                          <span className="text-[11px] text-gray-400">{day.phase}</span>
                        </div>
                        <h3 className="text-sm sm:text-base font-bold text-gray-100 group-hover:text-blue-300 transition">
                          {day.dayTitle}
                        </h3>
                        <div className="text-xs text-gray-400 mt-0.5">
                          {day.topics?.length || 0} argomenti ({dayCompletedTopics} completati)
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="hidden sm:inline-block text-xs font-medium text-gray-400 group-hover:text-gray-200 transition">
                        Visualizza lezioni
                      </span>
                      <div className="w-8 h-8 rounded-full bg-geminiDark flex items-center justify-center text-gray-400 group-hover:text-white group-hover:bg-blue-600 transition">
                        <ChevronRight size={16} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

          </main>
        )}

        {/* ------------------------------------------------------------- */}
        {/* VISTA 4: DETTAGLIO GIORNO CON EXPORT PDF E RESIZE IMMAGINI    */}
        {/* ------------------------------------------------------------- */}
        {currentView === 'day_detail' && activeProject && currentDayData && (
          <main className={`flex-1 flex flex-col h-full w-full overflow-hidden ${theme === 'light' ? 'bg-white text-slate-800' : 'bg-geminiDark text-gray-200'}`}>

            
            <div className={`flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-2.5 border-b shrink-0 transition ${
              theme === 'light' 
                ? 'bg-white/95 border-slate-200 shadow-sm text-slate-800' 
                : 'bg-geminiDarkSecondary/95 border-geminiBorder/60 text-gray-200'
            }`}>
              <div className="flex items-center gap-2">
                <button 
                  onClick={() => { handleStopSpeaking(); setCurrentView('study_plan'); }}
                  className={`flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl border transition ${
                    theme === 'light'
                      ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                      : 'bg-geminiDark hover:bg-geminiHover text-gray-300 border-geminiBorder'
                  }`}
                >
                  <ArrowLeft size={14} />
                  <span className="hidden sm:inline">{tr('backPlan')}</span>
                </button>

                {/* SWITCHER STILE ALGOR: COMPENDIO | MAPPA INTERATTIVA */}
                <div className={`flex items-center p-1 rounded-2xl border ${
                  theme === 'light' ? 'bg-slate-100 border-slate-200' : 'bg-geminiDark border-geminiBorder'
                }`}>
                  <button
                    onClick={() => setLessonStudyTab('compendio')}
                    className={`px-3 py-1 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                      lessonStudyTab === 'compendio'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <BookOpen size={13} />
                    <span>{tr('tabCompendium')}</span>
                  </button>
                  <button
                    onClick={() => { handleStopSpeaking(); setLessonStudyTab('mappa'); }}
                    className={`px-3 py-1 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                      lessonStudyTab === 'mappa'
                        ? 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Network size={13} />
                    <span>{tr('tabMap')}</span>
                  </button>
                  <button
                    onClick={() => { handleStopSpeaking(); setLessonStudyTab('flashcards'); }}
                    className={`px-3 py-1 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                      lessonStudyTab === 'flashcards'
                        ? 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Layers size={13} />
                    <span>{tr('tabFlashcards')}</span>
                  </button>
                </div>
              </div>
              
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap relative">
                {lessonMenuOpen && (
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setLessonMenuOpen(null)}
                  />
                )}

                <PomodoroStreakBar />

                {/* MENU AUDIO UNIFICATO (TTS + VELOCITÀ + PODCAST) */}
                <div className="relative z-40">
                  <button
                    type="button"
                    onClick={() => setLessonMenuOpen((prev) => (prev === 'audio' ? null : 'audio'))}
                    className={`flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl border transition ${
                      isSpeakingLesson
                        ? 'bg-rose-600 text-white border-rose-500 shadow-sm'
                        : lessonMenuOpen === 'audio'
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                          : theme === 'light'
                            ? 'bg-white hover:bg-rose-50 text-slate-800 border-rose-200'
                            : 'bg-geminiDark hover:bg-geminiHover text-gray-200 border-geminiBorder'
                    }`}
                    title="Ascolta la lezione o genera un Podcast"
                  >
                    {isSpeakingLesson ? <VolumeX size={14} /> : <Headphones size={14} className={lessonMenuOpen === 'audio' ? 'text-white' : 'text-indigo-500'} />}
                    <span>{isSpeakingLesson ? tr('btnReading') : tr('btnAudio')}</span>
                    <ChevronDown size={12} className={`transition-transform ${lessonMenuOpen === 'audio' ? 'rotate-180' : ''}`} />
                  </button>

                  {lessonMenuOpen === 'audio' && (
                    <div className={`absolute right-0 top-10 w-64 rounded-2xl border shadow-2xl p-2.5 space-y-2 z-50 animate-popup ${
                      theme === 'light'
                        ? 'bg-white border-rose-200 text-slate-800'
                        : 'bg-geminiDarkSecondary border-geminiBorder text-gray-100'
                    }`}>
                      <div className="px-2 pt-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                        Studio in Audio
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          handleToggleSpeakLesson();
                          setLessonMenuOpen(null);
                        }}
                        disabled={!currentSelectedTopic?.lesson}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-bold transition disabled:opacity-40 ${
                          isSpeakingLesson
                            ? 'bg-rose-500 text-white'
                            : theme === 'light'
                              ? 'bg-rose-50/70 hover:bg-rose-100 text-slate-900'
                              : 'bg-geminiDark hover:bg-geminiHover text-gray-100'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          {isSpeakingLesson ? <VolumeX size={15} /> : <Volume2 size={15} className="text-teal-500" />}
                          <span>{isSpeakingLesson ? 'Ferma lettura vocale' : 'Leggi ad alta voce'}</span>
                        </span>
                        <span className="text-[10px] opacity-75 font-mono">{speechRate}x</span>
                      </button>

                      <div className="px-2 py-1 flex items-center justify-between gap-1">
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-gray-400">Velocità voce</span>
                        <div className="flex items-center gap-1">
                          {[0.85, 1, 1.25, 1.5].map((rate) => (
                            <button
                              key={rate}
                              type="button"
                              onClick={() => setSpeechRate(rate)}
                              className={`px-2 py-1 rounded-lg text-[10px] font-bold font-mono transition ${
                                speechRate === rate
                                  ? 'bg-indigo-600 text-white'
                                  : theme === 'light'
                                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                    : 'bg-geminiDark hover:bg-geminiHover text-gray-300'
                              }`}
                            >
                              {rate}x
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="border-t border-geminiBorder/40 pt-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setLessonMenuOpen(null);
                            setIsPodcastOpen(true);
                          }}
                          disabled={!currentSelectedTopic?.lesson}
                          className={`w-full flex items-start gap-2.5 px-3 py-2.5 rounded-xl text-left transition disabled:opacity-40 ${
                            theme === 'light'
                              ? 'hover:bg-fuchsia-50 text-slate-800'
                              : 'hover:bg-geminiHover text-gray-100'
                          }`}
                        >
                          <Headphones size={16} className="text-fuchsia-500 shrink-0 mt-0.5" />
                          <div>
                            <div className="text-xs font-bold">Podcast di ripasso</div>
                            <div className="text-[10px] text-slate-500 dark:text-gray-400">Dialogo audio 3-5 min tra 2 speaker</div>
                          </div>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* ESAME ORALE VOCALE (SEMPRE CHIARO CON ETICHETTA) */}
                <button
                  type="button"
                  onClick={() => {
                    setLessonMenuOpen(null);
                    setIsOralExamOpen(true);
                  }}
                  disabled={!currentSelectedTopic?.lesson}
                  className="flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl border bg-indigo-500/10 hover:bg-indigo-500/20 disabled:opacity-40 text-indigo-600 dark:text-indigo-300 border-indigo-500/30 transition"
                  title="Simula interrogazione orale a voce su questa lezione"
                >
                  <GraduationCap size={14} />
                  <span>{tr('btnOral')}</span>
                </button>

                {/* MENU ALTRO (ESPORTA, CONDIVIDI, DSA, FORMATTA, RIGENERA) */}
                <div className="relative z-40">
                  <button
                    type="button"
                    onClick={() => setLessonMenuOpen((prev) => (prev === 'more' ? null : 'more'))}
                    className={`flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl border transition ${
                      lessonMenuOpen === 'more'
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                        : theme === 'light'
                          ? 'bg-white hover:bg-rose-50 text-slate-800 border-rose-200'
                          : 'bg-geminiDark hover:bg-geminiHover text-gray-200 border-geminiBorder'
                    }`}
                    title="Esporta, condividi, lettura facilitata e strumenti testo"
                  >
                    <MoreHorizontal size={15} />
                    <span className="hidden sm:inline">{tr('btnMore')}</span>
                  </button>

                  {lessonMenuOpen === 'more' && (
                    <div className={`absolute right-0 top-10 w-64 rounded-2xl border shadow-2xl p-2 space-y-1 z-50 animate-popup ${
                      theme === 'light'
                        ? 'bg-white border-rose-200 text-slate-800'
                        : 'bg-geminiDarkSecondary border-geminiBorder text-gray-100'
                    }`}>
                      <div className="px-2.5 pt-1 pb-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                        Esporta &amp; Condividi
                      </div>
                      <button
                        type="button"
                        onClick={() => { setLessonMenuOpen(null); handleDownloadLessonPDF(); }}
                        disabled={!currentSelectedTopic?.lesson || isExportingPDF}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold hover:bg-indigo-500/10 disabled:opacity-40 transition"
                      >
                        {isExportingPDF ? <RefreshCw size={14} className="animate-spin text-indigo-500" /> : <Download size={14} className="text-indigo-500" />}
                        <span>Esporta PDF Lezione</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => { setLessonMenuOpen(null); handleDownloadLessonWord(); }}
                        disabled={!currentSelectedTopic?.lesson}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold hover:bg-indigo-500/10 disabled:opacity-40 transition"
                      >
                        <FileText size={14} className="text-blue-500" />
                        <span>Esporta Word (.doc)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => { setLessonMenuOpen(null); handleShareCurrentLesson(); }}
                        disabled={!currentSelectedTopic?.lesson}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold hover:bg-indigo-500/10 disabled:opacity-40 transition"
                      >
                        <Share2 size={14} className="text-emerald-500" />
                        <span>Condividi Link Pubblico</span>
                      </button>

                      <div className="border-t border-geminiBorder/40 my-1 pt-1">
                        <div className="px-2.5 pb-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                          Lettura &amp; Editor
                        </div>
                        <button
                          type="button"
                          onClick={() => setReadingComfortMode((v) => !v)}
                          className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold hover:bg-indigo-500/10 transition"
                        >
                          <span className="flex items-center gap-2.5">
                            <Eye size={14} className="text-amber-500" />
                            <span>Lettura Facile (DSA)</span>
                          </span>
                          <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                            readingComfortMode ? 'bg-amber-500 text-white' : 'bg-slate-200 dark:bg-geminiDark text-slate-500'
                          }`}>
                            {readingComfortMode ? 'ON' : 'OFF'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowEditorToolbar((v) => !v);
                            setLessonMenuOpen(null);
                          }}
                          disabled={!currentSelectedTopic?.lesson}
                          className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold hover:bg-indigo-500/10 disabled:opacity-40 transition"
                        >
                          <span className="flex items-center gap-2.5">
                            <Pencil size={14} className="text-indigo-500" />
                            <span>Formatta testo</span>
                          </span>
                          <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                            showEditorToolbar ? 'bg-indigo-600 text-white' : 'bg-slate-200 dark:bg-geminiDark text-slate-500'
                          }`}>
                            {showEditorToolbar ? 'ON' : 'OFF'}
                          </span>
                        </button>
                      </div>

                      {currentSelectedTopic?.lesson && (
                        <div className="border-t border-geminiBorder/40 mt-1 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setLessonMenuOpen(null);
                              handleGenerateLesson(currentDayData.dayNumber, currentSelectedTopic);
                            }}
                            disabled={isGeneratingLesson}
                            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-500 hover:bg-rose-500/10 disabled:opacity-40 transition"
                          >
                            <RefreshCw size={14} className={isGeneratingLesson ? 'animate-spin' : ''} />
                            <span>Rigenera lezione</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {lessonStudyTab === 'mappa' && (
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 max-w-6xl mx-auto w-full">
                <ConceptMapView
                  compact
                  theme={theme}
                  activeProject={activeProject}
                  topicId={currentSelectedTopic?.id || null}
                  defaultTopicTitle={currentSelectedTopic?.title || activeProject?.description || ''}
                  defaultLessonContent={currentSelectedTopic?.lesson || ''}
                  maps={activeProject?.conceptMaps || []}
                  onSaveMaps={handleSaveConceptMaps}
                  onQuotaExceeded={(msg) => openBillingWithReason(msg)}
                />
              </div>
            )}

            {lessonStudyTab === 'flashcards' && (
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 max-w-6xl mx-auto w-full">
                <FlashcardsView
                  theme={theme}
                  activeProject={activeProject}
                  topicTitle={currentSelectedTopic?.title || activeProject?.description || ''}
                  lessonContent={currentSelectedTopic?.lesson || ''}
                  cards={activeProject?.flashcards || []}
                  errorBank={activeProject?.errorBank || []}
                  onSaveCards={handleSaveFlashcards}
                  onQuotaExceeded={(msg) => openBillingWithReason(msg)}
                />
              </div>
            )}

            <div className={`flex-1 flex flex-col md:flex-row h-full w-full overflow-hidden relative ${lessonStudyTab !== 'compendio' ? 'hidden' : ''}`}>

              {/* SIDEBAR SINISTRA CORSO STILE ALGOR (Sezioni / Pagine + Vedi progressi + Avvia verifica) */}
              <aside className={`hidden lg:flex w-64 shrink-0 flex-col border-r overflow-hidden ${
                theme === 'light'
                  ? 'bg-[#fdf7f9] border-rose-200/80 text-slate-800'
                  : 'bg-[#170c14] border-geminiBorder/60 text-gray-200'
              }`}>
                <div className="p-4 space-y-3 border-b border-geminiBorder/40">
                  <div className="text-xs font-bold leading-snug line-clamp-2 opacity-90">
                    {activeProject?.description || 'Progetto di Studio'}
                  </div>
                  <button
                    onClick={() => { handleStopSpeaking(); setCurrentView('project'); }}
                    className={`w-full py-2 px-3 rounded-xl text-xs font-semibold border flex items-center justify-center gap-2 transition ${
                      theme === 'light'
                        ? 'bg-white hover:bg-rose-50 border-rose-200 text-slate-700'
                        : 'bg-[#1c1018] hover:bg-geminiHover border-geminiBorder text-gray-200'
                    }`}
                  >
                    <Target size={14} className="text-indigo-400" />
                    <span>Vedi progressi</span>
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
                  {/* SEZIONE ATTIVA: SOLO GLI ARGOMENTI DEL GIORNO SELEZIONATO */}
                  <div className="space-y-1.5">
                    <div className="px-2 flex items-center justify-between">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-500">
                        Giorno {currentDayData?.dayNumber} · Da fare oggi
                      </span>
                      <span className="text-[10px] text-slate-400">{currentDayData?.date || ''}</span>
                    </div>
                    <div className="space-y-1">
                      {(currentDayData?.topics || []).map((t) => {
                        const isActiveTopic = currentSelectedTopic?.id === t.id;
                        return (
                          <button
                            key={t.id}
                            onClick={() => {
                              handleStopSpeaking();
                              setSelectedTopicId(t.id);
                              setFloatingPopup(null);
                              setSelectedImageEl(null);
                              setImageBoxRect(null);
                              lastLoadedTopicIdRef.current = null;
                            }}
                            className={`w-full text-left px-3 py-2.5 rounded-xl text-xs transition flex items-center gap-2 border ${
                              isActiveTopic
                                ? 'bg-indigo-600 text-white border-indigo-600 font-bold shadow-md shadow-indigo-600/20'
                                : theme === 'light'
                                  ? 'bg-white text-slate-700 border-rose-100 hover:border-indigo-300'
                                  : 'bg-[#1c1018] text-gray-200 border-geminiBorder hover:border-indigo-500/50'
                            }`}
                            title={t.title}
                          >
                            <span className={`w-2 h-2 rounded-full shrink-0 ${t.completed ? 'bg-emerald-400' : isActiveTopic ? 'bg-white' : 'bg-indigo-400/60'}`} />
                            <span className="truncate flex-1">{t.title}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* ANTEPRIMA PROSSIMI GIORNI (SEPARATA E RICHIUDIBILE PER NON CONFONDERSI) */}
                  {((activeProject?.schedule || []).filter((d) => d.dayNumber > (currentDayData?.dayNumber || 0)).length > 0) && (
                    <div className="pt-3 border-t border-geminiBorder/40 space-y-1.5">
                      <button
                        onClick={() => setExpandedSections(prev => ({ ...prev, _upcoming: !prev._upcoming }))}
                        className="w-full px-2 py-1 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400 hover:text-indigo-400 transition"
                      >
                        <span>Prossimi giorni ({(activeProject?.schedule || []).filter((d) => d.dayNumber > (currentDayData?.dayNumber || 0)).length})</span>
                        <ChevronDown size={13} className={`transition-transform ${expandedSections._upcoming ? '' : '-rotate-90'}`} />
                      </button>

                      {expandedSections._upcoming && (
                        <div className="space-y-1.5 pt-1 opacity-80">
                          {(activeProject?.schedule || [])
                            .filter((d) => d.dayNumber > (currentDayData?.dayNumber || 0))
                            .map((day) => {
                              const isTomorrow = day.dayNumber === (currentDayData?.dayNumber || 0) + 1;
                              return (
                                <button
                                  key={day.dayNumber}
                                  onClick={() => {
                                    handleStopSpeaking();
                                    setSelectedDayNumber(day.dayNumber);
                                    if (day.topics?.[0]) setSelectedTopicId(day.topics[0].id);
                                    setFloatingPopup(null);
                                    setSelectedImageEl(null);
                                    setImageBoxRect(null);
                                    lastLoadedTopicIdRef.current = null;
                                  }}
                                  className={`w-full text-left px-2.5 py-2 rounded-xl border transition space-y-0.5 ${
                                    theme === 'light'
                                      ? 'bg-rose-50/60 hover:bg-rose-100/70 border-rose-200/70 text-slate-700'
                                      : 'bg-geminiDark/60 hover:bg-geminiHover/60 border-geminiBorder/50 text-gray-300'
                                  }`}
                                >
                                  <div className="flex items-center justify-between text-[11px] font-bold">
                                    <span>{isTomorrow ? `Domani · Giorno ${day.dayNumber}` : `Giorno ${day.dayNumber}`}</span>
                                    <span className="text-[10px] opacity-70">{(day.topics || []).length} arg.</span>
                                  </div>
                                  <div className="text-[10px] opacity-70 truncate">
                                    {(day.topics || []).map((t) => t.title).join(' · ')}
                                  </div>
                                </button>
                              );
                            })}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* CTA IN BASSO STILE ALGOR */}
                <div className="p-3 border-t border-geminiBorder/40 space-y-2">
                  <button
                    onClick={() => { handleStopSpeaking(); setLessonStudyTab('mappa'); }}
                    className={`w-full py-2.5 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-2 transition ${
                      theme === 'light'
                        ? 'bg-white hover:bg-rose-50 border-rose-200 text-slate-800'
                        : 'bg-[#1c1018] hover:bg-geminiHover border-geminiBorder text-gray-200'
                    }`}
                  >
                    <Network size={14} className="text-indigo-400" />
                    <span>Mappa Concettuale</span>
                  </button>
                  <button
                    onClick={handleOpenSingleLessonQuizModal}
                    disabled={!currentSelectedTopic?.lesson}
                    className="w-full py-2.5 px-3 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/25 transition"
                  >
                    <HelpCircle size={14} />
                    <span>Avvia verifica</span>
                  </button>
                </div>
              </aside>
              
              {/* AREA LETTURA CENTRALE PULITA STILE ALGOR */}
              <div className="flex-1 flex flex-col h-full overflow-hidden">
                
                <div className="px-3 sm:px-6 py-2 border-b border-geminiBorder/30 shrink-0 space-y-2">
                  
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:hidden">
                      {(currentDayData?.topics || []).map(topic => (
                        <button
                          key={topic.id}
                          onClick={() => {
                            setSelectedTopicId(topic.id);
                            setFloatingPopup(null);
                            setSelectedImageEl(null);
                            setImageBoxRect(null);
                            lastLoadedTopicIdRef.current = null;
                          }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 whitespace-nowrap transition flex items-center gap-1.5 border ${
                            currentSelectedTopic?.id === topic.id
                              ? 'bg-indigo-600 text-white border-indigo-500 shadow-sm'
                              : 'bg-geminiDarkSecondary text-gray-400 border-geminiBorder hover:text-gray-200'
                          }`}
                        >
                          <span className="max-w-[180px] truncate">{topic.title}</span>
                          {topic.lesson && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />}
                        </button>
                      ))}
                    </div>

                    <div className="hidden lg:flex items-center gap-2 text-xs min-w-0">
                      <span className="font-bold text-slate-800 dark:text-gray-100 truncate">
                        {currentSelectedTopic?.title || currentDayData?.dayTitle}
                      </span>
                      {readingComfortMode && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30 shrink-0">
                          DSA ON
                        </span>
                      )}
                    </div>

                    {currentSelectedTopic && (
                      <div className="flex items-center gap-2 ml-auto shrink-0 flex-wrap">
                        {currentSelectedTopic.lesson ? (
                          <button
                            type="button"
                            onClick={() => handleToggleTopicComplete(currentDayData.dayNumber, currentSelectedTopic.id)}
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                              currentSelectedTopic.completed
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/35'
                                : theme === 'light'
                                  ? 'bg-white hover:bg-emerald-50 text-slate-700 border-slate-200 hover:border-emerald-300'
                                  : 'bg-geminiDarkSecondary hover:bg-emerald-500/10 text-gray-200 border-geminiBorder hover:border-emerald-500/40'
                            }`}
                          >
                            {currentSelectedTopic.completed ? <CheckCircle2 size={14} /> : <CheckSquare size={14} />}
                            <span>{currentSelectedTopic.completed ? tr('studiedDone') : tr('markStudied')}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleGenerateLesson(currentDayData.dayNumber, currentSelectedTopic)}
                            disabled={isGeneratingLesson}
                            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition shadow-sm ${
                              isGeneratingLesson 
                                ? 'bg-slate-200 dark:bg-geminiHover text-slate-500 dark:text-gray-400 cursor-not-allowed' 
                                : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-600/25'
                            }`}
                          >
                            {isGeneratingLesson ? <RefreshCw size={12} className="animate-spin" /> : <Sparkles size={12} />}
                            <span>Genera lezione</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* BARRA FORMATTAZIONE (VISIBILE SOLO SU RICHIESTA PER LETTURA PULITA STILE ALGOR) */}
                  {showEditorToolbar && currentSelectedTopic?.lesson && (
                    <div className="flex items-center gap-1 pt-1 overflow-x-auto text-xs text-gray-300 border-t border-geminiBorder/40">
                      
                      <select 
                        value={selectedFontFamily}
                        onChange={(e) => applyCustomFontFamily(e.target.value)}
                        className="bg-geminiDark border border-geminiBorder rounded-lg px-2 py-1 text-[11px] text-gray-200 focus:outline-none"
                        title="Carattere testo selezionato"
                      >
                        <option value="sans-serif">Sans-serif</option>
                        <option value="serif">Serif (Georgia)</option>
                        <option value="monospace">Monospace</option>
                        <option value="Arial">Arial</option>
                        <option value="Times New Roman">Times New Roman</option>
                        <option value="Courier New">Courier New</option>
                      </select>

                      <div className="flex items-center gap-1 bg-geminiDark border border-geminiBorder rounded-lg px-2 py-0.5">
                        <span className="text-[10px] text-gray-400">Dim:</span>
                        <select 
                          value={selectedFontSize}
                          onChange={(e) => applyCustomFontSize(Number(e.target.value))}
                          className="bg-transparent text-[11px] text-gray-200 focus:outline-none cursor-pointer"
                          title="Dimensione testo selezionato (4 - 32px)"
                        >
                          {fontSizes.map(size => (
                            <option key={size} value={size} className="bg-geminiDark text-gray-200">
                              {size}px
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="w-[1px] h-4 bg-geminiBorder mx-1" />

                      <button 
                        onClick={() => applyFormattingCommand('bold')}
                        className="p-1.5 hover:bg-geminiHover rounded-lg text-gray-300 hover:text-white transition"
                        title="Grassetto"
                      >
                        <Bold size={13} />
                      </button>
                      <button 
                        onClick={() => applyFormattingCommand('italic')}
                        className="p-1.5 hover:bg-geminiHover rounded-lg text-gray-300 hover:text-white transition"
                        title="Corsivo"
                      >
                        <Italic size={13} />
                      </button>
                      <button 
                        onClick={() => applyFormattingCommand('underline')}
                        className="p-1.5 hover:bg-geminiHover rounded-lg text-gray-300 hover:text-white transition"
                        title="Sottolineato"
                      >
                        <UnderlineIcon size={13} />
                      </button>

                      <div className="w-[1px] h-4 bg-geminiBorder mx-1" />

                      <button 
                        onClick={() => applyAlignment('left')}
                        className="p-1.5 hover:bg-geminiHover rounded-lg text-gray-300 hover:text-white transition"
                        title="Allinea a sinistra"
                      >
                        <AlignLeft size={13} />
                      </button>
                      <button 
                        onClick={() => applyAlignment('center')}
                        className="p-1.5 hover:bg-geminiHover rounded-lg text-gray-300 hover:text-white transition"
                        title="Centra"
                      >
                        <AlignCenter size={13} />
                      </button>
                      <button 
                        onClick={() => applyAlignment('right')}
                        className="p-1.5 hover:bg-geminiHover rounded-lg text-gray-300 hover:text-white transition"
                        title="Allinea a destra"
                      >
                        <AlignRight size={13} />
                      </button>
                      <button 
                        onClick={() => applyAlignment('justify')}
                        className="p-1.5 hover:bg-geminiHover rounded-lg text-gray-300 hover:text-white transition"
                        title="Giustifica testo"
                      >
                        <AlignJustify size={13} />
                      </button>

                      <div className="w-[1px] h-4 bg-geminiBorder mx-1" />

                      <button 
                        onClick={() => applyFormattingCommand('insertUnorderedList')}
                        className="p-1.5 hover:bg-geminiHover rounded-lg text-gray-300 hover:text-white transition"
                        title="Elenco puntato"
                      >
                        <List size={13} />
                      </button>
                      <button 
                        onClick={() => applyFormattingCommand('insertOrderedList')}
                        className="p-1.5 hover:bg-geminiHover rounded-lg text-gray-300 hover:text-white transition"
                        title="Elenco numerato"
                      >
                        <ListOrdered size={13} />
                      </button>

                      <div className="w-[1px] h-4 bg-geminiBorder mx-1" />

                      <input 
                        type="file" 
                        ref={imageUploadInputRef} 
                        accept="image/*" 
                        onChange={handleImageFileSelect} 
                        className="hidden" 
                      />
                      <button
                        onClick={() => imageUploadInputRef.current?.click()}
                        className="p-1.5 hover:bg-blue-600/30 text-blue-400 hover:text-blue-300 rounded-lg transition flex items-center gap-1 font-semibold"
                        title="Inserisci immagine nel documento"
                      >
                        <ImageIcon size={14} />
                        <span className="text-[10px]">Immagine</span>
                      </button>
                    </div>
                  )}

                </div>

                {/* CORPO DELLA LEZIONE CON SUPPORTO DRAG TO RESIZE */}
                <div className="flex-1 overflow-y-auto p-4 md:p-6 relative">
                  
                  {isGeneratingLesson ? (
                    <div className="h-full flex flex-col items-center justify-center text-center space-y-5 py-16 px-4 max-w-lg mx-auto">
                      <div className="w-12 h-12 rounded-2xl bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center">
                        <Sparkles size={24} className="text-indigo-400 animate-pulse" />
                      </div>
                      <div className="space-y-1.5">
                        <div className="text-sm font-extrabold text-slate-900 dark:text-gray-100">
                          Teamwork Multi-Agente in corso...
                        </div>
                        <div className="text-xs text-indigo-600 dark:text-indigo-300 font-medium">
                          {lessonGenStatus.text || 'Analisi del syllabus e pianificazione sezioni...'}
                        </div>
                      </div>
                      <div className="w-full grid grid-cols-3 gap-2 pt-1">
                        {[
                          { n: 1, title: '1. Admin', sub: 'Syllabus & Sezioni' },
                          { n: 2, title: '2. Teamwork', sub: '3 Lezioni Parallele' },
                          { n: 3, title: '3. Redazione', sub: 'Versione Definitiva' },
                        ].map((step) => {
                          const active = (lessonGenStatus.stage || 1) === step.n;
                          const done = (lessonGenStatus.stage || 1) > step.n;
                          return (
                            <div
                              key={step.n}
                              className={`p-2.5 rounded-xl border text-left transition ${
                                done
                                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-600 dark:text-emerald-300'
                                  : active
                                    ? 'bg-indigo-500/15 border-indigo-500/50 text-indigo-600 dark:text-indigo-200 shadow-sm'
                                    : 'bg-slate-100/70 dark:bg-geminiDarkSecondary/60 border-slate-200 dark:border-geminiBorder text-slate-400 dark:text-gray-500'
                              }`}
                            >
                              <div className="text-[11px] font-extrabold">{step.title}</div>
                              <div className="text-[10px] opacity-80">{step.sub}</div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : currentSelectedTopic?.lesson ? (
                    <div className="max-w-3xl mx-auto px-2 sm:px-6 py-4 space-y-4">
                      {currentSelectedTopic.quizScore && (
                        <div className="inline-flex items-center gap-1.5 bg-amber-500/15 text-amber-300 px-3 py-1 rounded-full border border-amber-500/30 text-xs font-bold">
                          <GraduationCap size={13} /> Ultima verifica: {currentSelectedTopic.quizScore}/30
                        </div>
                      )}

                      <div className="min-h-[540px] pb-24">
                        <div
                          ref={wysiwygEditorRef}
                          contentEditable="true"
                          suppressContentEditableWarning={true}
                          onInput={handleEditorInput}
                          onPaste={handleEditorPaste}
                          className={`wysiwyg-editor focus:outline-none select-text transition ${readingComfortMode ? 'reading-comfort rounded-2xl p-5' : ''}`}
                        />

                        {/* CARD INTERATTIVE VERO O FALSO STILE ALGOR (VERDE SE GIUSTO, ROSSO SE SBAGLIATO -> SALVA IN BANCA ERRORI) */}
                        <QuickTrueFalseWidget
                          questions={splitLessonAndTrueFalse(currentSelectedTopic?.lesson || '').questions}
                          topicId={currentSelectedTopic?.id || ''}
                          onWrongAnswer={(err) => handleAddErrorToBank({ ...err, topicTitle: currentSelectedTopic?.title || '' })}
                        />
                      </div>

                    </div>
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4 space-y-5 max-w-md mx-auto">
                      <div className="w-16 h-16 rounded-3xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-500 shadow-lg shadow-indigo-500/10">
                        <Sparkles size={28} />
                      </div>
                      <div className="space-y-1.5">
                        <div className="text-base font-extrabold text-slate-900 dark:text-gray-100">
                          {currentSelectedTopic?.title || 'Pronto a iniziare questa lezione?'}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-gray-400 leading-relaxed">
                          Mnemora preparerà un compendio completo dai tuoi materiali con spiegazioni chiare, tabelle e domande interattive.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-semibold">
                        <span className="px-2.5 py-1 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 border border-indigo-500/20">
                          📖 Compendio + Immagini
                        </span>
                        <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-300 border border-emerald-500/20">
                          ✅ Vero/Falso integrati
                        </span>
                        <span className="px-2.5 py-1 rounded-full bg-purple-500/10 text-purple-600 dark:text-purple-300 border border-purple-500/20">
                          🧠 Mappa &amp; Flashcard
                        </span>
                      </div>

                      {currentSelectedTopic && (
                        <button
                          type="button"
                          onClick={() => handleGenerateLesson(currentDayData.dayNumber, currentSelectedTopic)}
                          disabled={isGeneratingLesson}
                          className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white text-sm font-bold shadow-lg shadow-indigo-600/30 transition transform active:scale-95"
                        >
                          <Sparkles size={16} />
                          <span>{tr('generateLessonNow')}</span>
                        </button>
                      )}
                    </div>
                  )}

                </div>

              </div>

              {/* PULSANTE FLUTTUANTE "CHIEDI ALL'AI" STILE ALGOR (IN BASSO A DESTRA) */}
              {!isTutorDrawerOpen && (
                <button
                  onClick={() => setIsTutorDrawerOpen(true)}
                  className="fixed bottom-6 right-6 z-30 flex items-center gap-2.5 pl-2.5 pr-4 py-2 rounded-full bg-[#1c1018] hover:bg-[#2b1824] text-white border border-indigo-500/40 shadow-2xl shadow-indigo-500/25 transition hover:-translate-y-0.5"
                >
                  <span className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500 to-blue-500 flex items-center justify-center shadow-md">
                    <Sparkles size={15} className="text-white" />
                  </span>
                  <span className="text-xs font-bold">{tr('askTutor')}</span>
                  <Send size={13} className="text-indigo-300" />
                </button>
              )}

              {/* DRAWER LATERALE TUTOR AI (SI APRE SOLO SU RICHIESTA) */}
              <div className={`${isTutorDrawerOpen ? 'flex' : 'hidden'} fixed md:static inset-y-0 right-0 z-40 w-full sm:w-96 h-full flex-col bg-geminiDarkSecondary border-l border-geminiBorder/60 shrink-0 overflow-hidden shadow-2xl`}>
                
                <div className="px-4 py-3 border-b border-geminiBorder/40 bg-geminiDarkSecondary flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-2 text-xs font-bold text-gray-100">
                    <Bot size={16} className="text-indigo-400" />
                    <span>Tutor della Lezione</span>
                  </div>
                  <button
                    onClick={() => setIsTutorDrawerOpen(false)}
                    className="p-1 rounded-lg hover:bg-geminiHover text-gray-400 hover:text-white transition"
                    title="Chiudi Tutor"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
                  {lessonChatMessages.length === 0 ? (
                    <div className="h-full flex flex-col justify-center text-center p-3 text-gray-400 space-y-2">
                      <Sparkles size={20} className="mx-auto text-blue-400 mb-1" />
                      <p className="font-semibold text-gray-200">Chiedi o modifica il testo</p>
                      <p className="text-[11px] text-gray-500 leading-relaxed">
                        Chiedi spiegazioni oppure istruisci il tutor a inserire nuove informazioni direttamente nel documento.
                      </p>
                      <div className="space-y-1.5 pt-2 text-left">
                        <button
                          onClick={() => handleSendLessonChatMessage("Aggiungi una tabella riassuntiva dei concetti chiave")}
                          className="w-full text-[11px] p-2 rounded-xl bg-geminiDark hover:bg-geminiHover border border-geminiBorder text-gray-300 text-left transition"
                        >
                          + "Aggiungi una tabella riassuntiva"
                        </button>
                        <button
                          onClick={() => handleSendLessonChatMessage("Spiegami questo passaggio con un esempio pratico")}
                          className="w-full text-[11px] p-2 rounded-xl bg-geminiDark hover:bg-geminiHover border border-geminiBorder text-gray-300 text-left transition"
                        >
                          + "Spiegami con un esempio pratico"
                        </button>
                        <button
                          onClick={() => handleSendLessonChatMessage("Fammi 3 domande d'esame su questa lezione")}
                          className="w-full text-[11px] p-2 rounded-xl bg-geminiDark hover:bg-geminiHover border border-geminiBorder text-gray-300 text-left transition"
                        >
                          + "Fammi 3 domande d'esame"
                        </button>
                      </div>
                    </div>
                  ) : (
                    lessonChatMessages.map((msg, i) => (
                      <div 
                        key={i} 
                        className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                      >
                        <div className={`p-3 rounded-2xl max-w-[90%] leading-relaxed ${
                          msg.role === 'user'
                            ? 'bg-blue-600 text-white rounded-br-none'
                            : 'bg-geminiDark border border-geminiBorder text-gray-200 rounded-tl-none'
                        }`}>
                          <p className="whitespace-pre-wrap">{msg.text}</p>
                          {msg.hasUpdatedLesson && (
                            <div className="mt-2 pt-2 border-t border-geminiBorder/60 flex items-center justify-between text-[10px] text-emerald-400 font-semibold">
                              <span>✨ Documento aggiornato direttamente</span>
                              {previousLessonBackup && (
                                <button
                                  onClick={handleUndoChatbotChange}
                                  className="text-gray-400 hover:text-red-300 underline font-normal ml-2"
                                >
                                  Annulla
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    ))
                  )}

                  {isLessonChatLoading && (
                    <div className="flex items-center gap-2 p-2 text-[11px] text-gray-400 bg-geminiDark rounded-xl w-fit">
                      <RefreshCw size={12} className="animate-spin text-blue-400" />
                      <span>Il tutor sta elaborando...</span>
                    </div>
                  )}
                  <div ref={lessonChatEndRef} />
                </div>

                <div className="p-3 border-t border-geminiBorder/40 bg-geminiDarkSecondary shrink-0">
                  {/* Banner Dettatura Vocale Lezione */}
                  {isRecordingLessonAudio && (
                    <div className="flex items-center justify-between mb-2 px-3 py-1.5 bg-red-950/70 border border-red-500/60 rounded-xl text-[11px] text-red-200 animate-pulse">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                        <span>Ascolto vocale in corso...</span>
                      </div>
                      <button
                        onClick={handleToggleLessonVoiceRecording}
                        className="px-2 py-0.5 bg-red-600 hover:bg-red-500 text-white font-bold rounded-lg text-[10px] transition"
                      >
                        Stop
                      </button>
                    </div>
                  )}

                  {isTranscribingLessonAudio && (
                    <div className="flex items-center gap-2 mb-2 px-3 py-1.5 bg-blue-950/70 border border-blue-500/50 rounded-xl text-[11px] text-blue-200">
                      <RefreshCw size={12} className="animate-spin text-blue-400" />
                      <span>Trascrizione vocale...</span>
                    </div>
                  )}

                  <div className="flex items-center gap-1.5 bg-geminiDark border border-geminiBorder rounded-2xl px-3 py-1.5 focus-within:border-blue-500 transition">
                    <input
                      type="text"
                      value={lessonChatInput}
                      onChange={(e) => setLessonChatInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSendLessonChatMessage();
                        }
                      }}
                      placeholder="Chiedi, detta a voce o modifica..."
                      className="flex-1 bg-transparent text-xs text-gray-100 placeholder-gray-500 focus:outline-none"
                    />

                    {/* Bottone Microfono Dettatura Vocale AI */}
                    <button
                      type="button"
                      onClick={handleToggleLessonVoiceRecording}
                      disabled={isTranscribingLessonAudio}
                      className={`p-1.5 rounded-full transition ${
                        isRecordingLessonAudio 
                          ? 'bg-red-600 text-white animate-pulse' 
                          : 'text-gray-400 hover:text-amber-400 hover:bg-geminiHover'
                      }`}
                      title={isRecordingLessonAudio ? "Ferma registrazione" : "Dettatura vocale"}
                    >
                      {isRecordingLessonAudio ? <MicOff size={13} /> : <Mic size={13} />}
                    </button>

                    <button
                      onClick={() => handleSendLessonChatMessage()}
                      disabled={!lessonChatInput.trim() || isLessonChatLoading || isRecordingLessonAudio}
                      className={`p-1.5 rounded-full transition ${
                        lessonChatInput.trim() && !isLessonChatLoading && !isRecordingLessonAudio
                          ? 'bg-blue-600 text-white hover:bg-blue-500' 
                          : 'text-gray-600 cursor-not-allowed'
                      }`}
                      title="Invia messaggio"
                    >
                      <Send size={13} />
                    </button>
                  </div>
                </div>

              </div>

            </div>

          </main>
        )}

        {/* ------------------------------------------------------------- */}
        {/* VISTA 5: CHAT HOMEPAGE                                        */}
        {/* ------------------------------------------------------------- */}
        {currentView === 'chat' && (
          <div 
            onDragOver={handleChatDragOver}
            onDragEnter={handleChatDragOver}
            onDragLeave={handleChatDragLeave}
            onDrop={handleChatDrop}
            className="flex-1 flex flex-col h-full w-full overflow-hidden relative"
          >
            
            {/* OVERLAY DRAG & DROP */}
            {isDraggingOverChat && (
              <div className="absolute inset-0 z-50 bg-blue-950/85 border-4 border-dashed border-blue-400 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center animate-fadeIn pointer-events-none">
                <UploadCloud size={48} className="text-blue-400 animate-bounce mb-3" />
                <h3 className="text-lg font-bold text-white">Rilascia qui i tuoi file</h3>
                <p className="text-xs text-blue-200 mt-1">Puoi caricare fino a 10 file (PDF, immagini, Word, PPTX o testi)</p>
              </div>
            )}

            <div className="flex-1 overflow-y-auto w-full px-4 sm:px-6">
              <div className="max-w-4xl mx-auto py-6 space-y-6 pb-40">
                
                {messages.length === 0 ? (
                  <div className="space-y-6">
                    {/* INTESTAZIONE COMPATTA HOME */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <img src={logoImg} alt="Mnemora Logo" className="w-11 h-11 object-contain drop-shadow-md rounded-xl shrink-0" />
                        <div>
                          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-gray-100">
                            Cosa vuoi studiare oggi?
                          </h1>
                          <p className="text-xs text-slate-500 dark:text-gray-400">
                            {tr('homeSubtitle')}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* DUE RIQUADRI RETTANGOLARI IN ALTO: CHAT E PROGETTI */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <button
                        type="button"
                        onClick={() => setHomeTab('chats')}
                        className={`group relative overflow-hidden rounded-2xl p-5 text-left border-2 transition-all flex items-center justify-between gap-4 ${
                          homeTab === 'chats'
                            ? 'bg-gradient-to-br from-indigo-600/15 via-blue-600/10 to-transparent border-indigo-500 shadow-lg shadow-indigo-500/15'
                            : theme === 'light'
                              ? 'bg-white hover:bg-rose-50/60 border-rose-200/80 hover:border-indigo-400 shadow-sm'
                              : 'bg-geminiDarkSecondary/80 hover:bg-geminiDarkSecondary border-geminiBorder hover:border-indigo-500/50'
                        }`}
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 transition ${
                            homeTab === 'chats'
                              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                              : 'bg-indigo-500/15 text-indigo-500 group-hover:bg-indigo-600 group-hover:text-white'
                          }`}>
                            <MessageSquare size={22} />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-base font-extrabold text-slate-900 dark:text-white">{tr('tabChat')}</span>
                              <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                homeTab === 'chats'
                                  ? 'bg-indigo-600 text-white'
                                  : 'bg-slate-200 dark:bg-geminiHover text-slate-700 dark:text-gray-300'
                              }`}>
                                {conversations.length}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 dark:text-gray-400 mt-0.5 truncate">
                              {tr('tabChatDesc')}
                            </p>
                          </div>
                        </div>
                        <ChevronRight size={18} className={`shrink-0 transition ${homeTab === 'chats' ? 'text-indigo-500 translate-x-0.5' : 'text-slate-400'}`} />
                      </button>

                      <button
                        type="button"
                        onClick={() => setHomeTab('projects')}
                        className={`group relative overflow-hidden rounded-2xl p-5 text-left border-2 transition-all flex items-center justify-between gap-4 ${
                          homeTab === 'projects'
                            ? 'bg-gradient-to-br from-indigo-600/15 via-blue-600/10 to-transparent border-indigo-500 shadow-lg shadow-indigo-500/15'
                            : theme === 'light'
                              ? 'bg-white hover:bg-rose-50/60 border-rose-200/80 hover:border-indigo-400 shadow-sm'
                              : 'bg-geminiDarkSecondary/80 hover:bg-geminiDarkSecondary border-geminiBorder hover:border-indigo-500/50'
                        }`}
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 transition ${
                            homeTab === 'projects'
                              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                              : 'bg-indigo-500/15 text-indigo-500 group-hover:bg-indigo-600 group-hover:text-white'
                          }`}>
                            <FolderKanban size={22} />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-base font-extrabold text-slate-900 dark:text-white">{tr('tabProjects')}</span>
                              <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                homeTab === 'projects'
                                  ? 'bg-indigo-600 text-white'
                                  : 'bg-slate-200 dark:bg-geminiHover text-slate-700 dark:text-gray-300'
                              }`}>
                                {savedProjects.length}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 dark:text-gray-400 mt-0.5 truncate">
                              {tr('tabProjectsDesc')}
                            </p>
                          </div>
                        </div>
                        <ChevronRight size={18} className={`shrink-0 transition ${homeTab === 'projects' ? 'text-indigo-500 translate-x-0.5' : 'text-slate-400'}`} />
                      </button>
                    </div>

                    {/* ELENCO DINAMICO: PROGETTI */}
                    {homeTab === 'projects' && (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-500 dark:text-gray-400">
                            {tr('yourProjects')} ({savedProjects.length})
                          </h2>
                          <button
                            type="button"
                            onClick={handleStartWizard}
                            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white text-xs font-bold shadow-md shadow-indigo-600/20 transition"
                          >
                            <Plus size={14} />
                            <span>{tr('newProject')}</span>
                          </button>
                        </div>

                        {!savedProjects || savedProjects.length === 0 ? (
                          <div className={`rounded-2xl border-2 border-dashed p-10 text-center space-y-3 ${
                            theme === 'light'
                              ? 'bg-white border-rose-200 text-slate-600'
                              : 'bg-geminiDarkSecondary/50 border-geminiBorder text-gray-400'
                          }`}>
                            <FolderKanban size={32} className="mx-auto text-indigo-400 opacity-80" />
                            <div className="font-bold text-sm text-slate-800 dark:text-gray-100">
                              Nessun progetto di studio ancora creato
                            </div>
                            <p className="text-xs max-w-sm mx-auto">
                              Carica le tue dispense o scegli una materia per creare un piano giorno per giorno con lezioni, mappe concettuali e quiz d&apos;esame.
                            </p>
                            <button
                              type="button"
                              onClick={handleStartWizard}
                              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-md transition mt-1"
                            >
                              <Sparkles size={14} />
                              <span>Crea il tuo primo progetto</span>
                            </button>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                            {savedProjects.map((proj) => {
                              const daysCount = (proj.schedule || []).length;
                              let totalTopics = 0;
                              let doneTopics = 0;
                              (proj.schedule || []).forEach((d) => {
                                (d.topics || []).forEach((t) => {
                                  totalTopics += 1;
                                  if (t?.completed) doneTopics += 1;
                                });
                              });
                              const pct = totalTopics > 0 ? Math.round((doneTopics / totalTopics) * 100) : 0;

                              return (
                                <div
                                  key={proj.id}
                                  onClick={() => loadProjectWithFiles(proj)}
                                  className={`group rounded-2xl p-4 border cursor-pointer transition-all hover:-translate-y-0.5 flex flex-col justify-between gap-3 ${
                                    theme === 'light'
                                      ? 'bg-white hover:border-indigo-400 border-rose-200/80 shadow-sm hover:shadow-md'
                                      : 'bg-geminiDarkSecondary/85 hover:bg-geminiDarkSecondary border-geminiBorder hover:border-indigo-500/50'
                                  }`}
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-start gap-2.5 min-w-0">
                                      <div className="w-9 h-9 rounded-xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center shrink-0 mt-0.5">
                                        <Target size={16} />
                                      </div>
                                      <div className="min-w-0">
                                        <h3 className="font-bold text-sm text-slate-900 dark:text-gray-100 line-clamp-2 leading-snug">
                                          {proj.description || 'Progetto di Studio'}
                                        </h3>
                                        <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-500 dark:text-gray-400 flex-wrap">
                                          <span>{daysCount} giorni</span>
                                          <span>•</span>
                                          <span>{totalTopics} lezioni</span>
                                          {proj.examDate && (
                                            <>
                                              <span>•</span>
                                              <span className="text-indigo-500 font-semibold">Esame: {proj.examDate}</span>
                                            </>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={(e) => handleDeleteProject(e, proj.id)}
                                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 opacity-70 group-hover:opacity-100 transition shrink-0"
                                      title="Elimina progetto"
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  </div>

                                  <div className="space-y-1">
                                    <div className="flex items-center justify-between text-[11px]">
                                      <span className="text-slate-500 dark:text-gray-400">Avanzamento</span>
                                      <span className="font-bold text-indigo-500">{pct}%</span>
                                    </div>
                                    <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-geminiDark overflow-hidden">
                                      <div
                                        className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-blue-500 transition-all"
                                        style={{ width: `${pct}%` }}
                                      />
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {/* ELENCO DINAMICO: CHAT */}
                    {homeTab === 'chats' && (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-500 dark:text-gray-400">
                            Le tue Chat ({conversations.length})
                          </h2>
                          <button
                            type="button"
                            onClick={() => {
                              handleNewChat();
                              textareaRef.current?.focus();
                            }}
                            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white text-xs font-bold shadow-md shadow-indigo-600/20 transition"
                          >
                            <Plus size={14} />
                            <span>Nuova Chat</span>
                          </button>
                        </div>

                        {conversations && conversations.length > 0 ? (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {conversations.map((chat) => (
                              <div
                                key={chat.id}
                                onClick={() => handleSelectChat(chat)}
                                className={`group rounded-2xl p-4 border cursor-pointer transition-all hover:-translate-y-0.5 flex items-center justify-between gap-3 ${
                                  theme === 'light'
                                    ? 'bg-white hover:border-indigo-400 border-rose-200/80 shadow-sm hover:shadow-md'
                                    : 'bg-geminiDarkSecondary/85 hover:bg-geminiDarkSecondary border-geminiBorder hover:border-indigo-500/50'
                                }`}
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className="w-9 h-9 rounded-xl bg-blue-500/15 text-blue-500 flex items-center justify-center shrink-0">
                                    <MessageSquare size={16} />
                                  </div>
                                  <div className="min-w-0">
                                    <div className="font-bold text-sm text-slate-900 dark:text-gray-100 truncate">
                                      {chat.title || 'Conversazione'}
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-gray-400 mt-0.5">
                                      {(chat.messages || []).length} messaggi
                                    </div>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={(e) => handleDeleteChat(e, chat.id)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 opacity-70 group-hover:opacity-100 transition shrink-0"
                                  title="Elimina chat"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className={`rounded-2xl border-2 border-dashed p-8 text-center space-y-2 ${
                            theme === 'light'
                              ? 'bg-white border-rose-200 text-slate-600'
                              : 'bg-geminiDarkSecondary/50 border-geminiBorder text-gray-400'
                          }`}>
                            <MessageSquare size={28} className="mx-auto text-indigo-400 opacity-80" />
                            <div className="font-bold text-sm text-slate-800 dark:text-gray-100">
                              Nessuna chat salvata
                            </div>
                            <p className="text-xs">
                              Scrivi una domanda nella barra qui sotto o scegli uno spunto rapido per iniziare.
                            </p>
                          </div>
                        )}

                        {/* SPUNTI RAPIDI CHAT */}
                        <div className="pt-2 space-y-2">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            Avvia una chat veloce
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {[
                              { icon: BookOpen, text: "Spiegami un argomento complesso con parole semplici" },
                              { icon: FileText, text: "Crea uno schema riassuntivo con i punti chiave" },
                              { icon: GraduationCap, text: "Fammi 5 domande a risposta multipla per testarmi" },
                              { icon: Sparkles, text: "Analizza e confronta i file che trascino qui" }
                            ].map((item, idx) => (
                              <button
                                key={idx}
                                onClick={() => handleSendMessage(item.text)}
                                className={`flex items-start gap-3 p-3 rounded-xl border text-left transition group ${
                                  theme === 'light'
                                    ? 'bg-white hover:bg-rose-50/70 border-rose-200/70 hover:border-indigo-400'
                                    : 'bg-geminiDarkSecondary/70 hover:bg-geminiDarkSecondary border-geminiBorder/60 hover:border-indigo-500/40'
                                }`}
                              >
                                <item.icon size={16} className="text-indigo-500 shrink-0 mt-0.5" />
                                <span className="text-xs text-slate-700 dark:text-gray-300 group-hover:text-slate-900 dark:group-hover:text-white leading-relaxed">
                                  {item.text}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                  <div className="flex items-center justify-between pb-2 border-b border-geminiBorder/40">
                    <button
                      type="button"
                      onClick={() => {
                        setHomeTab('chats');
                        handleNewChat();
                      }}
                      className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-gray-400 hover:text-indigo-500 dark:hover:text-white transition"
                    >
                      <ArrowLeft size={14} />
                      <span>Torna alla Home (Chat & Progetti)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHomeTab('chats');
                        handleNewChat();
                      }}
                      className="text-xs font-bold px-3 py-1.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-500 transition flex items-center gap-1"
                    >
                      <Plus size={13} /> Nuova Chat
                    </button>
                  </div>
                  {messages.map((msg, idx) => (
                    <div 
                      key={idx} 
                      className={`group flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      {msg.role === 'assistant' && (
                        <div className="w-8 h-8 rounded-lg bg-blue-600/10 border border-blue-500/30 flex items-center justify-center shrink-0 mt-1 shadow-sm overflow-hidden p-1">
                          <img src={logoImg} alt="Mnemora" className="w-full h-full object-contain" />
                        </div>
                      )}

                      <div className={`flex flex-col max-w-[85%] sm:max-w-[78%] ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                        {msg.role === 'user' && editingMsgIdx === idx ? (
                          <div className="w-full min-w-[260px] sm:min-w-[420px] rounded-2xl p-3 bg-geminiDarkSecondary border border-indigo-500/50 shadow-lg space-y-2.5">
                            <textarea
                              rows={3}
                              value={editingMsgText}
                              onChange={(e) => setEditingMsgText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                  e.preventDefault();
                                  handleSaveEditedUserMessage(idx);
                                }
                              }}
                              className="w-full bg-geminiDark border border-geminiBorder rounded-xl p-2.5 text-sm text-gray-100 focus:outline-none focus:border-indigo-500 resize-none"
                              autoFocus
                            />
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() => { setEditingMsgIdx(null); setEditingMsgText(''); }}
                                className="px-3 py-1.5 rounded-xl text-xs font-semibold border border-geminiBorder text-gray-300 hover:bg-geminiHover transition"
                              >
                                Annulla
                              </button>
                              <button
                                onClick={() => handleSaveEditedUserMessage(idx)}
                                disabled={!editingMsgText.trim() || isLoading}
                                className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white shadow-sm transition flex items-center gap-1.5"
                              >
                                <Sparkles size={12} />
                                <span>Salva e Rigenera</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className={`rounded-2xl px-4 py-3 text-sm leading-relaxed break-words overflow-hidden ${
                            msg.role === 'user' 
                              ? 'bg-blue-600 text-white rounded-br-sm shadow-md whitespace-pre-wrap' 
                              : 'bg-geminiDarkSecondary border border-geminiBorder text-gray-200 rounded-tl-sm shadow-sm'
                          }`}>
                            {msg.files && msg.files.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 mb-2.5">
                                {msg.files.map((f, fi) => (
                                  <div key={fi} className="flex items-center gap-1.5 px-2 py-1 bg-black/30 rounded-lg text-xs text-gray-200 border border-white/10">
                                    {f.isImage ? <ImageIcon size={12} className="text-indigo-300" /> : <FileText size={12} className="text-blue-300" />}
                                    <span className="font-medium truncate max-w-[140px]">{f.name}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                            
                            {msg.role === 'user' ? (
                              <p className="whitespace-pre-wrap">{msg.text}</p>
                            ) : (
                              <div
                                className="chat-formatted max-w-none"
                                dangerouslySetInnerHTML={{ __html: renderMarkdownAndLatexToHtml(msg.text || '') }}
                              />
                            )}
                          </div>
                        )}

                        {/* AZIONI RAPIDE SOTTO IL MESSAGGIO (MODIFICA PER UTENTE, COPIA FORMATTATA PER AI) */}
                        {msg.role === 'user' && editingMsgIdx !== idx && !isLoading && (
                          <button
                            onClick={() => {
                              setEditingMsgIdx(idx);
                              setEditingMsgText(msg.text || '');
                            }}
                            className="mt-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold text-gray-400 hover:text-indigo-400 hover:bg-geminiDarkSecondary/80 flex items-center gap-1 opacity-75 group-hover:opacity-100 transition"
                            title="Modifica messaggio e rigenera la risposta"
                          >
                            <Pencil size={11} />
                            <span>Modifica</span>
                          </button>
                        )}

                        {msg.role === 'assistant' && msg.text && (
                          <div className="mt-1.5 flex items-center gap-2">
                            <button
                              onClick={() => handleCopyFormattedMessage(msg.text, idx)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border flex items-center gap-1.5 transition ${
                                copiedMsgIdx === idx
                                  ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                                  : 'bg-geminiDarkSecondary/70 hover:bg-geminiHover text-gray-400 hover:text-gray-100 border-geminiBorder/70'
                              }`}
                              title="Copia la risposta mantenendo titoli, grassetti, elenchi e tabelle"
                            >
                              {copiedMsgIdx === idx ? <Check size={12} /> : <Copy size={12} />}
                              <span>{copiedMsgIdx === idx ? 'Copiato con formattazione!' : 'Copia formattato'}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  </>
                )}

                {isLoading && (
                  <div className="flex gap-3 justify-start">
                    <div className="w-8 h-8 rounded-lg bg-blue-600/10 border border-blue-500/30 flex items-center justify-center shrink-0 mt-1 overflow-hidden p-1">
                      <img src={logoImg} alt="Mnemora" className="w-full h-full object-contain" />
                    </div>
                    <div className="bg-geminiDarkSecondary border border-geminiBorder px-4 py-3 rounded-2xl rounded-tl-sm text-sm text-gray-400 flex items-center gap-2">
                      <div className="w-2 h-2 rounded-full bg-blue-400 animate-pulse" />
                      <div className="w-2 h-2 rounded-full bg-blue-400 animate-pulse delay-150" />
                      <div className="w-2 h-2 rounded-full bg-blue-400 animate-pulse delay-300" />
                      <span className="ml-1 text-xs">Elaborazione della risposta...</span>
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            </div>

            {(messages.length > 0 || homeTab === 'chats') && (
            <footer className={`absolute bottom-0 inset-x-0 p-4 z-10 ${theme === 'light' ? 'bg-gradient-to-t from-[#fdf7f9] via-[#fdf7f9]/95 to-transparent' : 'bg-gradient-to-t from-geminiDark via-geminiDark to-transparent'}`}>

              <div className="max-w-3xl mx-auto">
                
                {attachedFiles.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-2 max-h-24 overflow-y-auto p-1 bg-geminiDarkSecondary/80 rounded-2xl border border-geminiBorder shadow-md">
                    {attachedFiles.map(file => (
                      <div 
                        key={file.id} 
                        className="flex items-center gap-1.5 px-2.5 py-1 bg-geminiDark border border-geminiBorder rounded-xl text-xs text-blue-300"
                      >
                        {file.isImage ? <ImageIcon size={13} className="text-indigo-400" /> : <FileText size={13} className="text-blue-400" />}
                        <span className="truncate max-w-[130px] font-medium text-[11px]">{file.name}</span>
                        <span className="text-gray-400 text-[10px]">({file.size})</span>
                        <button 
                          onClick={() => handleRemoveAttachedChatFile(file.id)}
                          className="p-0.5 hover:text-red-400 transition ml-0.5"
                          title="Rimuovi file"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                    <span className="text-[10px] text-gray-400 self-center px-1">
                      {attachedFiles.length}/10 file
                    </span>
                  </div>
                )}

                {isRecordingAudio && (
                  <div className="flex items-center justify-between gap-2 mb-2 px-4 py-2 bg-red-950/60 border border-red-500/50 rounded-2xl text-xs text-red-200 animate-pulse shadow-lg">
                    <div className="flex items-center gap-2">
                      <div className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping" />
                      <span className="font-bold">Registrazione vocale in corso... Parla pure</span>
                    </div>
                    <button
                      onClick={handleToggleVoiceRecording}
                      className="px-3 py-1 bg-red-600 hover:bg-red-500 text-white font-bold rounded-xl text-xs transition"
                    >
                      Termina e Trascrivi
                    </button>
                  </div>
                )}

                {isTranscribingAudio && (
                  <div className="flex items-center gap-2 mb-2 px-4 py-2 bg-blue-950/60 border border-blue-500/50 rounded-2xl text-xs text-blue-200 shadow-lg">
                    <RefreshCw size={14} className="animate-spin text-blue-400" />
                    <span>Trascrizione vocale in corso...</span>
                  </div>
                )}

                <div className="flex items-end gap-2 bg-geminiDarkSecondary border border-geminiBorder rounded-3xl px-4 py-2.5 shadow-xl focus-within:border-blue-500 transition">
                  
                  <input 
                    type="file" 
                    ref={fileInputRef}
                    multiple
                    onChange={handleChatFileSelect}
                    accept=".pdf,.txt,.docx,.pptx,image/*"
                    className="hidden"
                  />
                  <button 
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="p-2 text-gray-400 hover:text-blue-400 hover:bg-geminiHover rounded-full transition mb-0.5"
                    title="Allega fino a 10 file (o trascinali qui)"
                  >
                    <Paperclip size={18} />
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleVoiceRecording}
                    disabled={isTranscribingAudio}
                    className={`p-2 rounded-full transition mb-0.5 ${
                      isRecordingAudio 
                        ? 'bg-red-600 text-white animate-pulse' 
                        : 'text-gray-400 hover:text-amber-400 hover:bg-geminiHover'
                    }`}
                    title={isRecordingAudio ? "Ferma registrazione" : "Dettatura vocale"}
                  >
                    {isRecordingAudio ? <MicOff size={18} /> : <Mic size={18} />}
                  </button>

                  <textarea 
                    ref={textareaRef}
                    value={inputPrompt}
                    onChange={handleTextareaInput}
                    onKeyDown={handleKeyDown}
                    placeholder="Scrivi, detta con il microfono o trascina fino a 10 file..."
                    rows={1}
                    className="flex-1 bg-transparent text-gray-100 placeholder-gray-500 text-sm focus:outline-none resize-none py-1 max-h-44"
                  />

                  <button 
                    type="button"
                    onClick={() => handleSendMessage()}
                    disabled={(!inputPrompt.trim() && attachedFiles.length === 0) || isLoading || isRecordingAudio}
                    className={`p-2 rounded-full transition mb-0.5 ${
                      (inputPrompt.trim() || attachedFiles.length > 0) && !isLoading && !isRecordingAudio
                        ? 'bg-blue-600 text-white hover:bg-blue-500 shadow-sm' 
                        : 'text-gray-600 bg-transparent cursor-not-allowed'
                    }`}
                    title="Invia messaggio"
                  >
                    <Send size={16} />
                  </button>
                </div>
                
                <div className="text-center mt-2 text-[11px] text-gray-500 flex items-center justify-center gap-2 flex-wrap">
                  <span>Trascina file fino a 10 elementi • Dettatura vocale • Esportazione PDF</span>
                  <span>•</span>
                  <button
                    type="button"
                    onClick={() => { setLegalModalTab('terms'); setLegalModalOpen(true); }}
                    className="hover:underline hover:text-gray-400 transition"
                  >
                    Termini
                  </button>
                  <span>•</span>
                  <button
                    type="button"
                    onClick={() => { setLegalModalTab('privacy'); setLegalModalOpen(true); }}
                    className="hover:underline hover:text-gray-400 transition"
                  >
                    Privacy
                  </button>
                </div>
              </div>
            </footer>
            )}

          </div>
        )}
      {/* ------------------------------------------------------------- */}
            {/* ------------------------------------------------------------- */}
      {/* MODALE RITAGLIO IMMAGINE (CROP) */}
      {isCropModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-popup">
          <div className={`w-full max-w-xl border rounded-3xl p-6 shadow-2xl space-y-5 transition ${
            theme === 'light' ? 'bg-white border-slate-200 text-slate-800' : 'bg-geminiDarkSecondary border-geminiBorder text-gray-100'
          }`}>
            <div className="flex items-center justify-between border-b border-geminiBorder/60 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-600/20 text-blue-500 flex items-center justify-center">
                  <Crop size={18} />
                </div>
                <div>
                  <h3 className="font-bold text-sm">Ritaglia e Modifica Immagine</h3>
                  <p className="text-[11px] text-gray-400">Regola i bordi da ritagliare sui quattro lati</p>
                </div>
              </div>
              <button
                onClick={() => setIsCropModalOpen(false)}
                className="p-1 text-gray-400 hover:text-white rounded-lg transition"
              >
                <X size={18} />
              </button>
            </div>

            {/* Anteprima con ritaglio visivo */}
            <div className="w-full h-64 bg-slate-900 rounded-2xl flex items-center justify-center overflow-hidden relative p-4 border border-slate-700">
              <div
                className="relative overflow-hidden transition-all flex items-center justify-center"
                style={{
                  clipPath: `inset(${cropInset.top}% ${cropInset.right}% ${cropInset.bottom}% ${cropInset.left}%)`,
                }}
              >
                <img src={cropImageSrc} alt="Preview" className="max-h-56 max-w-full object-contain" />
              </div>
            </div>

            {/* Controlli di ritaglio sui 4 lati */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block text-[10px] font-bold text-gray-400 mb-1">Taglia Alto: {cropInset.top}%</label>
                <input
                  type="range"
                  min="0"
                  max="45"
                  value={cropInset.top}
                  onChange={(e) => setCropInset(prev => ({ ...prev, top: parseInt(e.target.value) || 0 }))}
                  className="w-full accent-blue-600 cursor-pointer"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-gray-400 mb-1">Taglia Basso: {cropInset.bottom}%</label>
                <input
                  type="range"
                  min="0"
                  max="45"
                  value={cropInset.bottom}
                  onChange={(e) => setCropInset(prev => ({ ...prev, bottom: parseInt(e.target.value) || 0 }))}
                  className="w-full accent-blue-600 cursor-pointer"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-gray-400 mb-1">Taglia Sinistra: {cropInset.left}%</label>
                <input
                  type="range"
                  min="0"
                  max="45"
                  value={cropInset.left}
                  onChange={(e) => setCropInset(prev => ({ ...prev, left: parseInt(e.target.value) || 0 }))}
                  className="w-full accent-blue-600 cursor-pointer"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-gray-400 mb-1">Taglia Destra: {cropInset.right}%</label>
                <input
                  type="range"
                  min="0"
                  max="45"
                  value={cropInset.right}
                  onChange={(e) => setCropInset(prev => ({ ...prev, right: parseInt(e.target.value) || 0 }))}
                  className="w-full accent-blue-600 cursor-pointer"
                />
              </div>
            </div>

            {/* Pulsanti Modal */}
            <div className="flex items-center justify-between pt-2 border-t border-geminiBorder/60">
              <button
                type="button"
                onClick={() => setCropInset({ top: 0, bottom: 0, left: 0, right: 0 })}
                className="px-3 py-1.5 text-xs text-gray-400 hover:text-white transition"
              >
                Reimposta
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsCropModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-gray-400 hover:text-white rounded-xl transition"
                >
                  Annulla
                </button>
                <button
                  type="button"
                  onClick={handleApplyCrop}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl text-xs transition shadow-md flex items-center gap-1.5"
                >
                  <CheckCircle2 size={14} />
                  <span>Applica Ritaglio</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODALI LEGALI E AUTENTICAZIONE                                 */}
      {/* ------------------------------------------------------------- */}

      {/* ------------------------------------------------------------- */}
      {/* MODALE DI PRIMO ACCESSO: ACCETTAZIONE OBBLIGATORIA TOS & PRIVACY */}
      {/* ------------------------------------------------------------- */}
      {user && !hasAcceptedTos && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-popup">
          <div className={`w-full max-w-lg border rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5 transition ${
            theme === 'light' ? 'bg-white border-slate-200 text-slate-800' : 'bg-geminiDarkSecondary border-geminiBorder text-gray-100'
          }`}>
            <div className="text-center space-y-2">
              <div className="w-14 h-14 mx-auto flex items-center justify-center rounded-2xl bg-blue-600/20 text-blue-500 border border-blue-500/30">
                <ShieldCheck size={28} />
              </div>
              <h3 className={`text-xl font-extrabold tracking-tight ${theme === 'light' ? 'text-slate-900' : 'text-gray-100'}`}>
                Termini di Servizio e Privacy Policy
              </h3>
              <p className={`text-xs max-w-sm mx-auto ${theme === 'light' ? 'text-slate-500' : 'text-gray-400'}`}>
                Benvenuto su Mnemora. Prima di iniziare, è necessario prendere visione e accettare le condizioni di utilizzo e l'informativa privacy (GDPR).
              </p>
            </div>

            {/* Documenti Legali Cliccabili */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => { setLegalModalTab('terms'); setLegalModalOpen(true); }}
                className={`p-3 rounded-2xl border text-left transition hover:border-blue-500 ${
                  theme === 'light' ? 'bg-slate-50 border-slate-200' : 'bg-geminiDark border-geminiBorder'
                }`}
              >
                <FileText size={18} className="text-blue-500 mb-1" />
                <div className="text-xs font-bold">Termini di Servizio</div>
                <div className="text-[10px] text-gray-400">Abbonamento e regole d'uso</div>
              </button>

              <button
                type="button"
                onClick={() => { setLegalModalTab('privacy'); setLegalModalOpen(true); }}
                className={`p-3 rounded-2xl border text-left transition hover:border-blue-500 ${
                  theme === 'light' ? 'bg-slate-50 border-slate-200' : 'bg-geminiDark border-geminiBorder'
                }`}
              >
                <ShieldCheck size={18} className="text-emerald-500 mb-1" />
                <div className="text-xs font-bold">Privacy Policy (GDPR)</div>
                <div className="text-[10px] text-gray-400">Protezione e diritti sui dati</div>
              </button>
            </div>

            {/* Caselle di Spunta Obbligatorie */}
            <div className="space-y-3 pt-2 text-xs">
              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={tosChecked}
                  onChange={(e) => setTosChecked(e.target.checked)}
                  className="mt-0.5 rounded border-gray-600 text-blue-600 focus:ring-blue-500 cursor-pointer"
                />
                <span className={`text-[11px] leading-snug ${theme === 'light' ? 'text-slate-700' : 'text-gray-300'}`}>
                  Dichiaro di aver letto, compreso e di accettare integralmente i <strong>Termini di Servizio</strong> e l'<strong>Informativa sulla Privacy</strong>.
                </span>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={recessoChecked}
                  onChange={(e) => setRecessoChecked(e.target.checked)}
                  className="mt-0.5 rounded border-gray-600 text-blue-600 focus:ring-blue-500 cursor-pointer"
                />
                <span className={`text-[11px] leading-snug ${theme === 'light' ? 'text-slate-700' : 'text-gray-300'}`}>
                  Accetto che la fornitura del servizio digitale inizi immediatamente e prendo atto che ciò comporta la <strong>rinuncia al diritto di recesso</strong> di 14 giorni ai sensi dell'art. 59 del Codice del Consumo.
                </span>
              </label>
            </div>

            {/* Pulsante Conferma */}
            <button
              type="button"
              onClick={handleAcceptTos}
              disabled={!tosChecked || !recessoChecked}
              className="w-full py-3.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold rounded-2xl text-xs transition shadow-xl shadow-blue-600/25 flex items-center justify-center gap-2"
            >
              <CheckCircle2 size={16} />
              <span>Accetta e Continua su Mnemora</span>
            </button>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* MODALE VISUALIZZAZIONE DOCUMENTI LEGALI (TOS & PRIVACY)       */}
      {/* ------------------------------------------------------------- */}
      {legalModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-popup">
          <div className={`w-full max-w-2xl border rounded-3xl p-6 sm:p-8 shadow-2xl relative space-y-4 max-h-[85vh] flex flex-col transition ${
            theme === 'light' ? 'bg-white border-slate-200 text-slate-800' : 'bg-geminiDarkSecondary border-geminiBorder text-gray-100'
          }`}>
            <button
              onClick={() => setLegalModalOpen(false)}
              className="absolute top-5 right-5 text-gray-400 hover:text-white p-1 rounded-xl transition"
              title="Chiudi"
            >
              <X size={18} />
            </button>

            {/* Tabs */}
            <div className="flex items-center gap-2 border-b border-geminiBorder/60 pb-3 shrink-0">
              <button
                type="button"
                onClick={() => setLegalModalTab('terms')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
                  legalModalTab === 'terms'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-gray-400 hover:text-gray-200 hover:bg-geminiHover'
                }`}
              >
                Termini di Servizio
              </button>
              <button
                type="button"
                onClick={() => setLegalModalTab('privacy')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
                  legalModalTab === 'privacy'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-gray-400 hover:text-gray-200 hover:bg-geminiHover'
                }`}
              >
                Informativa Privacy & Cookie (GDPR)
              </button>
            </div>

            {/* Contenuto Documento Scorrevole */}
            <div className="flex-1 overflow-y-auto pr-2 space-y-4 text-xs leading-relaxed text-slate-600 dark:text-gray-300">
              {legalModalTab === 'terms' ? (
                <div className="space-y-3">
                  <p className="text-[11px] opacity-75">Ultimo aggiornamento: {LEGAL_INFO.lastUpdated} · Titolare: {LEGAL_INFO.ownerName} (P.IVA: {LEGAL_INFO.vatNumber})</p>

                  <h4 className="text-sm font-bold text-slate-900 dark:text-gray-100">1. Oggetto del Servizio e Trasparenza AI (Reg. UE 2024/1689)</h4>
                  <p>{LEGAL_INFO.brandName} è una piattaforma web SaaS di supporto didattico per studenti delle scuole superiori e dell&apos;università. In conformità al Regolamento (UE) 2024/1689 (AI Act), informiamo l&apos;utente che piani di studio, lezioni, mappe mentali, flashcard, podcast, glossari e simulazioni d&apos;esame sono generati mediante sistemi di Intelligenza Artificiale. Tali output possono contenere imprecisioni o semplificazioni e devono sempre essere verificati sui testi ufficiali del docente.</p>

                  <h4 className="text-sm font-bold text-slate-900 dark:text-gray-100">2. Piani, Abbonamento e Fatturazione</h4>
                  <p>{LEGAL_INFO.brandName} offre un piano gratuito di prova una tantum (protetto da controllo anti-multi-account per dispositivo) e piani mensili in abbonamento: <strong>Plus (9,99 €/mese)</strong>, <strong>Pro (17,99 €/mese)</strong> e <strong>Ultra (29,99 €/mese)</strong>, IVA inclusa ove applicabile, con rinnovo automatico mensile. I pagamenti sono elaborati in modo sicuro tramite Stripe Inc. L&apos;utente può cambiare piano o disdire in qualsiasi momento dal proprio profilo tramite il Customer Portal di Stripe senza penali né vincoli di permanenza.</p>

                  <h4 className="text-sm font-bold text-slate-900 dark:text-gray-100">3. Diritto di Recesso e Contenuti Digitali</h4>
                  <p>Ai sensi dell&apos;art. 59, comma 1, lettera (o) del D.Lgs. 206/2005 (Codice del Consumo), il diritto di recesso di 14 giorni è escluso per la fornitura di contenuto/servizio digitale la cui esecuzione è iniziata con l&apos;accordo espresso del consumatore e con l&apos;accettazione della perdita del diritto di recesso a seguito dell&apos;attivazione immediata del servizio.</p>

                  <h4 className="text-sm font-bold text-slate-900 dark:text-gray-100">4. Requisiti di Età e Minori</h4>
                  <p>In conformità all&apos;art. 8 GDPR e all&apos;art. 2-quinquies del D.Lgs. 196/2003 (Codice Privacy italiano), la registrazione autonoma è consentita a utenti che abbiano compiuto almeno <strong>14 anni</strong>. Per gli utenti minori di 18 anni, la sottoscrizione di piani a pagamento deve avvenire con l&apos;autorizzazione o tramite chi esercita la responsabilità genitoriale.</p>

                  <h4 className="text-sm font-bold text-slate-900 dark:text-gray-100">5. Registrazione Audio in Aula (Sbobinatura)</h4>
                  <p>Qualora l&apos;utente utilizzi la funzione di registrazione o caricamento audio di lezioni universitarie/scolastiche, dichiara e garantisce di farlo nel rispetto dei regolamenti del proprio istituto e dei diritti del docente, per <strong>uso strettamente personale di studio</strong>, con espresso divieto di diffusione, pubblicazione o cessione a terzi della registrazione o della sbobina.</p>

                  <h4 className="text-sm font-bold text-slate-900 dark:text-gray-100">6. Condivisione Pubblica di Contenuti (Link Condivisi)</h4>
                  <p>Utilizzando il pulsante &quot;Condividi&quot;, l&apos;utente genera volontariamente un link pubblico in sola lettura accessibile a chiunque disponga dell&apos;URL. L&apos;utente è l&apos;unico responsabile dei contenuti condivisi e si impegna a non pubblicare materiale protetto da diritto d&apos;autore di terzi o contenente dati personali/sensibili altrui.</p>

                  <h4 className="text-sm font-bold text-slate-900 dark:text-gray-100">7. Limitazione di Responsabilità e Disclaimer Medico/Scientifico</h4>
                  <p>{LEGAL_INFO.brandName} è uno strumento integrativo allo studio e non sostituisce i testi accademici ufficiali né garantisce l&apos;esito degli esami. Eventuali contenuti generati in ambito medico, sanitario, biologico o giuridico hanno <strong>esclusivo scopo didattico</strong> e non costituiscono in alcun caso consulenza medica, diagnosi, prescrizione clinica o parere legale.</p>

                  <h4 className="text-sm font-bold text-slate-900 dark:text-gray-100">8. Uso Accettabile e Account Personale</h4>
                  <p>Ogni account è strettamente personale e non cedibile. È vietato caricare materiale illecito, diffamatorio o in violazione del copyright, nonché tentare di aggirare i limiti del piano gratuito mediante account multipli o automazioni.</p>

                  <h4 className="text-sm font-bold text-slate-900 dark:text-gray-100">9. Legge Applicabile e Foro Competente</h4>
                  <p>I presenti Termini sono regolati dalla legge italiana. Per i consumatori residenti in Italia è competente in via esclusiva il giudice del luogo di residenza o domicilio del consumatore ai sensi del D.Lgs. 206/2005.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-[11px] opacity-75">Informativa resa ai sensi dell&apos;art. 13 del Regolamento (UE) 2016/679 (GDPR) · Aggiornata al {LEGAL_INFO.lastUpdated}</p>

                  <h4 className="text-sm font-bold text-slate-900 dark:text-gray-100">1. Titolare del Trattamento</h4>
                  <p>Il Titolare del trattamento è <strong>{LEGAL_INFO.ownerName}</strong>, P.IVA <strong>{LEGAL_INFO.vatNumber}</strong>, con sede in {LEGAL_INFO.legalAddress}. Contatti: email <strong>{LEGAL_INFO.supportEmail}</strong> · PEC <strong>{LEGAL_INFO.pecEmail}</strong>.</p>

                  <h4 className="text-sm font-bold text-slate-900 dark:text-gray-100">2. Categorie di Dati, Finalità e Basi Giuridiche</h4>
                  <ul className="list-disc ml-4 space-y-1">
                    <li><strong>Dati di account</strong> (nome, email, stato abbonamento): necessari all&apos;erogazione del servizio e gestione pagamenti (<em>art. 6, par. 1, lett. b GDPR — esecuzione del contratto</em>).</li>
                    <li><strong>Materiali e contenuti didattici</strong> (file caricati, lezioni, mappe, flashcard, chat, cronologia quiz): elaborati esclusivamente per fornire le funzionalità richieste dall&apos;utente (<em>art. 6, par. 1, lett. b GDPR</em>).</li>
                    <li><strong>Registrazioni audio e dettatura vocale</strong>: elaborate <strong>esclusivamente in transito</strong> per la trascrizione testuale e <strong>non archiviate permanentemente</strong> sui nostri server (<em>art. 6, par. 1, lett. b GDPR</em>).</li>
                    <li><strong>Impronta crittografica anonima del dispositivo (Device Hash)</strong>: per il solo piano gratuito viene calcolato un hash SHA-256 non reversibile di parametri tecnici del browser per prevenire abusi e creazione di account multipli sul medesimo dispositivo (<em>art. 6, par. 1, lett. f GDPR — legittimo interesse alla prevenzione frodi</em>).</li>
                    <li><strong>Dati fiscali e di fatturazione</strong>: trattati per adempiere agli obblighi contabili e tributari di legge (<em>art. 6, par. 1, lett. c GDPR</em>).</li>
                  </ul>

                  <h4 className="text-sm font-bold text-slate-900 dark:text-gray-100">3. Trattamento con Intelligenza Artificiale (No-Training)</h4>
                  <p>I testi, i documenti e gli audio inviati vengono elaborati tramite API enterprise di Google (Gemini) e OpenAI. In conformità alle policy API enterprise, i dati degli utenti <strong>non vengono utilizzati per l&apos;addestramento</strong> di modelli pubblici di intelligenza artificiale.</p>

                  <h4 className="text-sm font-bold text-slate-900 dark:text-gray-100">4. Sub-responsabili e Trasferimenti Extra-UE</h4>
                  <p>I dati sono ospitati su infrastrutture sicure con cifratura HTTPS/TLS: <strong>Supabase</strong> (database e storage, regione UE), <strong>Stripe Inc.</strong> (pagamenti), <strong>Netlify Inc.</strong> (hosting web e serverless), <strong>Google LLC</strong> e <strong>OpenAI LLC</strong> (elaborazione AI API). Eventuali trasferimenti verso gli Stati Uniti avvengono nel rispetto del Capo V del GDPR sulla base dell&apos;<strong>EU-US Data Privacy Framework</strong> e delle <strong>Clausole Contrattuali Standard (SCC)</strong> della Commissione Europea.</p>

                  <h4 className="text-sm font-bold text-slate-900 dark:text-gray-100">5. Tempi di Conservazione (Data Retention)</h4>
                  <p>I dati dell&apos;account e i materiali di studio sono conservati per l&apos;intera durata dell&apos;iscrizione e cancellati immediatamente in caso di eliminazione dell&apos;account. I documenti fiscali e di fatturazione sono conservati per <strong>10 anni</strong> come previsto dal Codice Civile. L&apos;hash anonimo anti-frode del piano gratuito è conservato in forma pseudonimizzata non riconducibile all&apos;identità personale per finalità di sicurezza.</p>

                  <h4 className="text-sm font-bold text-slate-900 dark:text-gray-100">6. Condivisione Pubblica di Link</h4>
                  <p>I contenuti per i quali l&apos;utente crea volontariamente un link condiviso (<code>?share=...</code>) sono resi accessibili in sola lettura a chiunque possieda il link. L&apos;utente può richiederne la rimozione in qualsiasi momento o eliminando il proprio account.</p>

                  <h4 className="text-sm font-bold text-slate-900 dark:text-gray-100">7. Cookie e Storage Tecnici</h4>
                  <p>{LEGAL_INFO.brandName} utilizza esclusivamente <strong>cookie, localStorage e IndexedDB tecnici</strong> strettamente necessari per autenticazione, preferenza tema, persistenza dei file locali e sicurezza anti-frode. Non vengono installati cookie di profilazione pubblicitaria o tracciamento di terze parti.</p>

                  <h4 className="text-sm font-bold text-slate-900 dark:text-gray-100">8. Diritti dell&apos;Interessato e Cancellazione Self-Service (Artt. 15–22 GDPR)</h4>
                  <p>L&apos;utente ha diritto di accesso, rettifica, portabilità, limitazione, opposizione e <strong>cancellazione definitiva (diritto all&apos;oblio)</strong>. È possibile eliminare autonomamente e immediatamente il proprio account e tutti i dati associati dal menu <strong>Profilo → Elimina account e dati (GDPR)</strong>, oppure scrivendo a <strong>{LEGAL_INFO.supportEmail}</strong>.</p>

                  <h4 className="text-sm font-bold text-slate-900 dark:text-gray-100">9. Diritto di Reclamo</h4>
                  <p>Qualora ritenga che il trattamento violi il GDPR, l&apos;utente ha diritto di proporre reclamo all&apos;Autorità Garante per la protezione dei dati personali (<a href="https://www.garanteprivacy.it" target="_blank" rel="noreferrer" className="text-indigo-500 underline">www.garanteprivacy.it</a>).</p>
                </div>
              )}
            </div>

            {/* Footer Modale */}
            <div className="pt-2 border-t border-geminiBorder/60 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setLegalModalOpen(false)}
                className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition shadow-sm"
              >
                Ho Letto e Compreso
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODALE AUTENTICAZIONE SUPABASE (ACCEDI / REGISTRATI / RECUPERA) */}
      {/* ------------------------------------------------------------- */}
      {isAuthModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-popup">
          <div className="bg-geminiDarkSecondary border border-geminiBorder w-full max-w-md rounded-3xl p-6 sm:p-8 shadow-2xl relative space-y-6">
            <button
              onClick={() => setIsAuthModalOpen(false)}
              className="absolute top-5 right-5 p-2 text-gray-400 hover:text-white hover:bg-geminiHover rounded-xl transition"
              title="Chiudi"
            >
              <X size={18} />
            </button>

            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 mx-auto flex items-center justify-center text-white shadow-lg shadow-blue-600/20">
                <GraduationCap size={24} />
              </div>
              <h2 className="text-xl font-bold text-gray-100">
                {authMode === 'login' && 'Accedi a Mnemora'}
                {authMode === 'signup' && 'Crea il tuo Account'}
                {authMode === 'reset' && 'Recupera Password'}
              </h2>
              <p className="text-xs text-gray-400">
                {authMode === 'login' && 'Sincronizza le tue guide e le tue chat su tutti i tuoi dispositivi.'}
                {authMode === 'signup' && 'Unisciti a Mnemora per salvare i tuoi piani di studio nel cloud.'}
                {authMode === 'reset' && 'Inserisci la tua email per ricevere il link di ripristino.'}
              </p>
            </div>

            {/* Switcher Tab Accedi / Registrati */}
            {authMode !== 'reset' && (
              <div className="flex bg-geminiDark p-1 rounded-2xl border border-geminiBorder">
                <button
                  onClick={() => { setAuthMode('login'); setAuthError(''); setAuthSuccess(''); }}
                  className={`flex-1 py-2 text-xs font-semibold rounded-xl transition ${
                    authMode === 'login'
                      ? 'bg-geminiDarkSecondary text-blue-400 shadow-md border border-geminiBorder/60'
                      : 'text-gray-400 hover:text-gray-200'
                  }`}
                >
                  Accedi
                </button>
                <button
                  onClick={() => { setAuthMode('signup'); setAuthError(''); setAuthSuccess(''); }}
                  className={`flex-1 py-2 text-xs font-semibold rounded-xl transition ${
                    authMode === 'signup'
                      ? 'bg-geminiDarkSecondary text-blue-400 shadow-md border border-geminiBorder/60'
                      : 'text-gray-400 hover:text-gray-200'
                  }`}
                >
                  Registrati
                </button>
              </div>
            )}

            {/* Banner Errore / Successo */}
            {authError && (
              <div className="bg-red-500/10 border border-red-500/30 p-3.5 rounded-2xl flex items-center gap-2.5 text-xs text-red-400">
                <AlertTriangle size={16} className="shrink-0" />
                <span>{authError}</span>
              </div>
            )}
            {authSuccess && (
              <div className="bg-emerald-500/10 border border-emerald-500/30 p-3.5 rounded-2xl flex items-center gap-2.5 text-xs text-emerald-400">
                <CheckCircle2 size={16} className="shrink-0" />
                <span>{authSuccess}</span>
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleAuthSubmit} className="space-y-4">
              {authMode === 'signup' && (
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold text-gray-300 uppercase tracking-wider">
                    Nome Completo
                  </label>
                  <div className="relative flex items-center">
                    <User size={16} className="absolute left-3.5 text-gray-400" />
                    <input
                      type="text"
                      required
                      value={authFullName}
                      onChange={(e) => setAuthFullName(e.target.value)}
                      placeholder="es. Mario Rossi"
                      className="w-full bg-geminiDark border border-geminiBorder rounded-2xl pl-10 pr-4 py-3 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:border-blue-500 transition"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-[11px] font-semibold text-gray-300 uppercase tracking-wider">
                  Email
                </label>
                <div className="relative flex items-center">
                  <Mail size={16} className="absolute left-3.5 text-gray-400" />
                  <input
                    type="email"
                    required
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    placeholder="nome@esempio.it"
                    className="w-full bg-geminiDark border border-geminiBorder rounded-2xl pl-10 pr-4 py-3 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:border-blue-500 transition"
                  />
                </div>
              </div>

              {authMode !== 'reset' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-[11px] font-semibold text-gray-300 uppercase tracking-wider">
                      Password
                    </label>
                    {authMode === 'login' && (
                      <button
                        type="button"
                        onClick={() => { setAuthMode('reset'); setAuthError(''); setAuthSuccess(''); }}
                        className="text-[11px] text-blue-400 hover:underline"
                      >
                        Password dimenticata?
                      </button>
                    )}
                  </div>
                  <div className="relative flex items-center">
                    <Lock size={16} className="absolute left-3.5 text-gray-400" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      placeholder="Minimo 6 caratteri"
                      className="w-full bg-geminiDark border border-geminiBorder rounded-2xl pl-10 pr-4 py-3 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:border-blue-500 transition"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={isAuthSubmitting}
                className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-50 text-white font-semibold py-3.5 rounded-2xl shadow-lg shadow-blue-600/25 transition transform active:scale-98 flex items-center justify-center gap-2 text-sm"
              >
                {isAuthSubmitting ? (
                  <>
                    <RefreshCw size={16} className="animate-spin" />
                    <span>Elaborazione in corso...</span>
                  </>
                ) : (
                  <>
                    {authMode === 'login' && (
                      <>
                        <LogIn size={16} />
                        <span>Accedi</span>
                      </>
                    )}
                    {authMode === 'signup' && (
                      <>
                        <Sparkles size={16} />
                        <span>Crea Account</span>
                      </>
                    )}
                    {authMode === 'reset' && (
                      <>
                        <Mail size={16} />
                        <span>Invia Link di Recupero</span>
                      </>
                    )}
                  </>
                )}
              </button>
            </form>

            {authMode === 'reset' && (
              <div className="text-center pt-2">
                <button
                  onClick={() => { setAuthMode('login'); setAuthError(''); setAuthSuccess(''); }}
                  className="text-xs text-blue-400 hover:underline font-semibold"
                >
                  Torna al Login
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {shareToast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl bg-emerald-600 text-white text-xs font-bold shadow-2xl max-w-[92vw] truncate">
          {shareToast}
        </div>
      )}

      <OralExamModal
        isOpen={isOralExamOpen}
        onClose={() => setIsOralExamOpen(false)}
        theme={theme}
        topicTitle={currentSelectedTopic?.title || activeProject?.description || ''}
        examDescription={activeProject?.description || ''}
        lessonContent={currentSelectedTopic?.lesson || ''}
        onQuotaExceeded={(msg) => openBillingWithReason(msg)}
      />

      <PodcastPlayerModal
        isOpen={isPodcastOpen}
        onClose={() => setIsPodcastOpen(false)}
        theme={theme}
        topicTitle={currentSelectedTopic?.title || activeProject?.description || ''}
        examDescription={activeProject?.description || ''}
        lessonContent={currentSelectedTopic?.lesson || ''}
        onQuotaExceeded={(msg) => openBillingWithReason(msg)}
      />

      <LectureRecorderModal
        isOpen={isLectureRecorderOpen}
        onClose={() => setIsLectureRecorderOpen(false)}
        theme={theme}
        examDescription={activeProject?.description || ''}
        onSaveAsLesson={handleSaveRecordedLecture}
        onQuotaExceeded={(msg) => openBillingWithReason(msg)}
      />

      <ErrorBankModal
        isOpen={isErrorBankOpen}
        onClose={() => setIsErrorBankOpen(false)}
        theme={theme}
        errorBank={activeProject?.errorBank || []}
        onResolveError={handleResolveError}
        onClearAll={handleClearErrorBank}
        onTurnIntoFlashcards={() => {
          setCurrentView('day_detail');
          setLessonStudyTab('flashcards');
        }}
      />

      <GlossaryModal
        isOpen={isGlossaryOpen}
        onClose={() => setIsGlossaryOpen(false)}
        theme={theme}
        activeProject={activeProject}
        entries={activeProject?.glossary || []}
        onSaveEntries={handleSaveGlossary}
        onQuotaExceeded={(msg) => openBillingWithReason(msg)}
      />

      {isSettingsModalOpen && user && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
          <div
            className={`w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-3xl border p-6 shadow-2xl space-y-5 ${
              theme === 'light'
                ? 'bg-white border-rose-200 text-slate-900'
                : 'bg-[#1c1018] border-[#3e2133] text-gray-100'
            }`}
          >
            <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-[#3e2133] pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center">
                  <Settings size={18} />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm sm:text-base">Impostazioni Account</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Dati del profilo, piano e gestione privacy</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSettingsModalOpen(false)}
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-[#2b1824] transition"
              >
                <X size={16} />
              </button>
            </div>

            {/* DATI PERSONALI */}
            <div className={`p-4 rounded-2xl border space-y-2.5 text-xs ${
              theme === 'light' ? 'bg-rose-50/40 border-rose-200/80' : 'bg-[#120a10] border-[#3e2133]'
            }`}>
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-500">Dati Utente</div>
              <div className="flex items-center justify-between gap-2">
                <span className="opacity-70">Nome</span>
                <span className="font-bold truncate">{user.user_metadata?.full_name || 'Studente'}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="opacity-70">Email</span>
                <span className="font-bold truncate">{user.email}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="opacity-70">ID Account</span>
                <span className="font-mono text-[11px] opacity-80 truncate max-w-[200px]">{user.id}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="opacity-70">Piano Attivo</span>
                <span className="font-extrabold text-indigo-500">
                  Piano {currentTierLabel}{isPro ? ' (Attivo)' : ' (Prova)'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="opacity-70">Dati salvati nel cloud</span>
                <span className="font-semibold">
                  {(savedProjects || []).length} progetti · {(conversations || []).length} chat
                </span>
              </div>
              {user.created_at && (
                <div className="flex items-center justify-between gap-2">
                  <span className="opacity-70">Iscritto dal</span>
                  <span className="font-semibold">{new Date(user.created_at).toLocaleDateString('it-IT')}</span>
                </div>
              )}
            </div>

            {/* AZIONI RAPIDE PIANO E DOCUMENTI LEGALI */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setIsSettingsModalOpen(false);
                  openBillingWithReason('');
                }}
                className="py-2.5 px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition"
              >
                <CreditCard size={14} />
                <span>{isPro ? 'Gestisci Abbonamento' : 'Vedi Piani e Upgrade'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsSettingsModalOpen(false);
                  setLegalModalTab('privacy');
                  setLegalModalOpen(true);
                }}
                className={`py-2.5 px-3.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                  theme === 'light'
                    ? 'bg-white hover:bg-rose-50 border-rose-200 text-slate-700'
                    : 'bg-[#120a10] hover:bg-[#2b1824] border-[#3e2133] text-gray-200'
                }`}
              >
                <ShieldCheck size={14} className="text-indigo-500" />
                <span>Termini &amp; Privacy (GDPR)</span>
              </button>
            </div>

            {/* ZONA PERICOLOSA: ELIMINA ACCOUNT E DATI */}
            <div className="p-4 rounded-2xl border border-rose-500/35 bg-rose-500/10 space-y-2.5">
              <div className="text-xs font-extrabold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                <AlertTriangle size={14} />
                <span>Zona Pericolosa · Diritto all&apos;Oblio (Art. 17 GDPR)</span>
              </div>
              <p className="text-[11px] opacity-85 leading-relaxed">
                Puoi eliminare definitivamente il tuo account e tutti i tuoi dati personali (progetti, lezioni, mappe, flashcard, chat) e disdire subito qualsiasi abbonamento attivo.
              </p>
              <button
                type="button"
                onClick={() => {
                  setIsSettingsModalOpen(false);
                  setDeleteAccountConfirm('');
                  setDeleteAccountError('');
                  setIsDeleteAccountModalOpen(true);
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition"
              >
                <Trash2 size={13} />
                <span>Elimina account e tutti i dati</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {isDeleteAccountModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
          <div className="w-full max-w-md rounded-3xl border border-rose-500/40 bg-geminiDarkSecondary p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-rose-500 font-extrabold text-sm">
                <AlertTriangle size={18} />
                <span>Elimina Account e Dati (GDPR)</span>
              </div>
              <button
                type="button"
                onClick={() => setIsDeleteAccountModalOpen(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-white"
              >
                <X size={16} />
              </button>
            </div>
            <p className="text-xs text-gray-300 leading-relaxed">
              Questa azione è <strong>irreversibile</strong>: eliminerà definitivamente il tuo account, tutti i progetti, le lezioni, le mappe concettuali, le flashcard, le chat e disdirà immediatamente qualsiasi abbonamento Stripe attivo.
            </p>
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-gray-400">
                Digita <span className="text-rose-400">ELIMINA</span> per confermare:
              </label>
              <input
                type="text"
                value={deleteAccountConfirm}
                onChange={(e) => setDeleteAccountConfirm(e.target.value)}
                placeholder="ELIMINA"
                className="w-full px-3.5 py-2 rounded-xl bg-geminiDark border border-geminiBorder text-xs font-bold uppercase tracking-wider focus:outline-none focus:border-rose-500"
              />
            </div>
            {deleteAccountError && (
              <div className="text-xs text-rose-400 font-semibold">{deleteAccountError}</div>
            )}
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsDeleteAccountModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold border border-geminiBorder hover:bg-geminiHover transition"
              >
                Annulla
              </button>
              <button
                type="button"
                onClick={handleDeleteAccount}
                disabled={isDeletingAccount || deleteAccountConfirm.trim().toUpperCase() !== 'ELIMINA'}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white transition"
              >
                {isDeletingAccount ? 'Eliminazione...' : 'Elimina definitivamente'}
              </button>
            </div>
          </div>
        </div>
      )}

      <BillingModal
        isOpen={isBillingModalOpen}
        onClose={() => { setIsBillingModalOpen(false); setBillingReason(''); }}
        isPro={isPro}
        usageInfo={usageInfo}
        reasonMessage={billingReason}
        userEmail={user?.email || ''}
        userId={user?.id || null}
      />

      </div>
    </div>
  );
}
