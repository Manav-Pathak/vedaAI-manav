import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import {
  AlertCircle, ArrowLeft, ArrowRight, Bell, BriefcaseBusiness, Check,
  CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, ClipboardList,
  FileCheck2, FileText, GraduationCap, House, Library, LoaderCircle, Menu, Minus,
  PanelLeftClose, Plus, RotateCcw, ScanText, School, Sparkles, Upload, X,
} from "lucide-react";

/* ------------------------------------------------------------------ */
/* Tiny inlined UI primitives (replacing shadcn/radix/sonner)          */
/* ------------------------------------------------------------------ */

function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "default" | "ghost" | "outline";
  size?: "default" | "sm" | "lg" | "icon" | "icon-sm";
};

function Button({ variant = "default", size = "default", className, ...props }: ButtonProps) {
  return <button className={cn("btn", `btn-${variant}`, `btn-${size}`, className)} {...props} />;
}

function Progress({ value = 0, className }: { value?: number; className?: string }) {
  return (
    <div className={cn("progress", className)}>
      <div className="progress-fill" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

// Accordion (multiple, controlled) --------------------------------------------
const AccordionCtx = createContext<{ open: string[]; toggle: (value: string) => void }>({
  open: [], toggle: () => undefined,
});
const AccordionItemCtx = createContext<string>("");

function Accordion({ value, onValueChange, children }: {
  type: "multiple"; value: string[]; onValueChange: (value: string[]) => void; children: ReactNode;
}) {
  const toggle = (item: string) =>
    onValueChange(value.includes(item) ? value.filter((entry) => entry !== item) : [...value, item]);
  return <AccordionCtx.Provider value={{ open: value, toggle }}>{children}</AccordionCtx.Provider>;
}

function AccordionItem({ value, className, children, onClick }: {
  value: string; className?: string; children: ReactNode; onClick?: () => void;
}) {
  return (
    <div className={className} data-slot="accordion-item" onClick={onClick}>
      <AccordionItemCtx.Provider value={value}>{children}</AccordionItemCtx.Provider>
    </div>
  );
}

function AccordionTrigger({ className, children }: { className?: string; children: ReactNode }) {
  const { open, toggle } = useContext(AccordionCtx);
  const value = useContext(AccordionItemCtx);
  const isOpen = open.includes(value);
  return (
    <button
      type="button" data-state={isOpen ? "open" : "closed"}
      className={cn("accordion-trigger", className)}
      onClick={(event) => { event.stopPropagation(); toggle(value); }}
    >
      {children}
      <ChevronDown className="accordion-chevron" />
    </button>
  );
}

function AccordionContent({ className, children }: { className?: string; children: ReactNode }) {
  const { open } = useContext(AccordionCtx);
  const value = useContext(AccordionItemCtx);
  if (!open.includes(value)) return null;
  return <div className={className}>{children}</div>;
}

// Tabs ------------------------------------------------------------------------
const TabsCtx = createContext<{ value: string; setValue: (value: string) => void }>({
  value: "", setValue: () => undefined,
});

function Tabs({ defaultValue, className, children }: {
  defaultValue: string; className?: string; children: ReactNode;
}) {
  const [value, setValue] = useState(defaultValue);
  return <div className={className}><TabsCtx.Provider value={{ value, setValue }}>{children}</TabsCtx.Provider></div>;
}

function TabsList({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={className} role="tablist">{children}</div>;
}

function TabsTrigger({ value, children }: { value: string; children: ReactNode }) {
  const { value: current, setValue } = useContext(TabsCtx);
  return (
    <button type="button" role="tab" data-state={current === value ? "active" : "inactive"} onClick={() => setValue(value)}>
      {children}
    </button>
  );
}

function TabsContent({ value, children }: { value: string; children: ReactNode }) {
  const { value: current } = useContext(TabsCtx);
  if (current !== value) return null;
  return <div data-slot="tabs-content">{children}</div>;
}

// Toaster ---------------------------------------------------------------------
type ToastItem = { id: number; kind: "success" | "error"; message: string };
const toastListeners = new Set<(toast: ToastItem) => void>();
let nextToastId = 0;
function emitToast(kind: ToastItem["kind"], message: string) {
  const toastItem = { id: (nextToastId += 1), kind, message };
  toastListeners.forEach((listener) => listener(toastItem));
}
const toast = {
  success: (message: string) => emitToast("success", message),
  error: (message: string) => emitToast("error", message),
};

function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);
  useEffect(() => {
    const listener = (toastItem: ToastItem) => {
      setItems((current) => [...current, toastItem]);
      window.setTimeout(() => setItems((current) => current.filter((entry) => entry.id !== toastItem.id)), 4200);
    };
    toastListeners.add(listener);
    return () => { toastListeners.delete(listener); };
  }, []);
  return (
    <div className="toaster">
      {items.map((item) => (
        <div key={item.id} className={`toast toast-${item.kind}`}>
          {item.kind === "success" ? <CheckCircle2 /> : <AlertCircle />}
          <span>{item.message}</span>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Domain types                                                         */
/* ------------------------------------------------------------------ */

type AppStage = "upload" | "processing" | "results";
type PageImage = { pageNumber: number; blob: Blob; previewUrl: string; width: number; height: number; sourceName: string };
type Question = { id: string; printed_number: string; text: string; order: number; max_marks: number | null; source_page: number };
type Box = { ymin: number; xmin: number; ymax: number; xmax: number };
type Region = Box & { page: number };
type DetectedAnswer = {
  key: string; questionId: string | null; writtenLabel: string | null; transcript: string;
  regions: Region[]; mappingReason: string; confidence: number;
};
type Grade = {
  question_id: string; status: "correct" | "partial" | "incorrect" | "unanswered" | "needs_review";
  score: number; max_marks: number; feedback: string; expected_answer: string;
};
type ResultState = { questions: Question[]; answers: DetectedAnswer[]; grades: Grade[]; answerPages: PageImage[] };
type UploadSelection = { files: File[]; label: string };

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
const MAX_SOURCE_UPLOAD_MB = 30;
let pdfModulePromise: Promise<typeof import("pdfjs-dist")> | null = null;

function loadPdfModule() {
  if (!pdfModulePromise) {
    pdfModulePromise = import("pdfjs-dist").then((pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
      return pdfjs;
    });
  }
  return pdfModulePromise;
}

function canvasToBlob(canvas: HTMLCanvasElement, quality = 0.86): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Could not render document page"))),
      "image/jpeg",
      quality,
    );
  });
}

async function renderImageFile(file: File, pageNumber: number): Promise<PageImage> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1800 / bitmap.width);
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas rendering is not available in this browser");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await canvasToBlob(canvas);
  return { pageNumber, blob, previewUrl: URL.createObjectURL(blob), width, height, sourceName: file.name };
}

async function renderUploads(files: File[]): Promise<PageImage[]> {
  const pages: PageImage[] = [];
  let pageNumber = 1;
  for (const file of files) {
    if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
      const pdfjs = await loadPdfModule();
      const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
      for (let index = 1; index <= pdf.numPages; index += 1) {
        const page = await pdf.getPage(index);
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: Math.min(2.2, Math.max(1.35, 1700 / base.width)) });
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Canvas rendering is not available in this browser");
        context.fillStyle = "#fff";
        context.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvas, canvasContext: context, viewport }).promise;
        const blob = await canvasToBlob(canvas);
        pages.push({ pageNumber, blob, previewUrl: URL.createObjectURL(blob), width: canvas.width, height: canvas.height, sourceName: file.name });
        page.cleanup();
        pageNumber += 1;
      }
      await pdf.destroy();
    } else if (file.type.startsWith("image/")) {
      pages.push(await renderImageFile(file, pageNumber));
      pageNumber += 1;
    } else {
      throw new Error(`${file.name} is not a supported PDF or image`);
    }
  }
  return pages;
}

async function parseApiResponse<T>(response: Response): Promise<T> {
  const payload = await response.json().catch(() => ({ detail: "Unexpected server response" }));
  if (!response.ok) throw new Error(payload.detail || `Request failed with status ${response.status}`);
  return payload as T;
}

function revokePages(pages: PageImage[]) { pages.forEach((page) => URL.revokeObjectURL(page.previewUrl)); }
function formatFileSelection(files: File[]) {
  if (!files.length) return "";
  return files.length === 1 ? files[0].name : `${files.length} image pages selected`;
}

function mergeAnswerBlocks(blocks: DetectedAnswer[]): DetectedAnswer[] {
  const matched = new Map<string, DetectedAnswer>();
  const unmatched: DetectedAnswer[] = [];
  for (const block of blocks) {
    if (!block.questionId) { unmatched.push(block); continue; }
    const existing = matched.get(block.questionId);
    if (!existing) { matched.set(block.questionId, block); continue; }
    matched.set(block.questionId, {
      ...existing,
      transcript: [existing.transcript, block.transcript].filter(Boolean).join("\n"),
      regions: [...existing.regions, ...block.regions],
      confidence: Math.min(existing.confidence, block.confidence),
      mappingReason: `${existing.mappingReason} Continued on another region/page.`,
    });
  }
  return [...matched.values(), ...unmatched];
}

/* ------------------------------------------------------------------ */
/* Screens                                                              */
/* ------------------------------------------------------------------ */

function AppSidebar() {
  return (
    <aside className="app-sidebar">
      <div className="brand-block">
        <div className="brand-identity"><div className="brand-mark" aria-hidden="true">V</div><span>VedaAI</span></div>
        <button className="sidebar-collapse" type="button" aria-label="Collapse sidebar"><PanelLeftClose /></button>
      </div>
      <button className="teacher-toolkit" type="button"><Sparkles /> AI Teacher&apos;s Toolkit</button>
      <nav className="sidebar-nav" aria-label="Primary navigation">
        <button type="button"><House /> Home</button>
        <button type="button"><GraduationCap /> My Classroom</button>
        <button type="button"><ClipboardList /> Assignments</button>
        <button type="button" className="active"><BriefcaseBusiness /> Exams</button>
        <button type="button"><Library /> My Library</button>
      </nav>
      <div className="sidebar-spacer" />
      <div className="school-profile">
        <div className="school-mark"><School /></div>
        <div><strong>Delhi Public School</strong><span>Bokaro Steel City</span></div>
      </div>
    </aside>
  );
}

function AppHeader({ stage, onBack }: { stage: AppStage; onBack: () => void }) {
  return (
    <header className="app-header">
      <div className="header-crumb">
        <Button variant="ghost" size="icon" aria-label="Go back" onClick={onBack}><ArrowLeft /></Button>
        <FileText /><span>{stage === "results" ? "Mapped assessment" : "Exams"}</span>
      </div>
      <div className="header-actions">
        <Button variant="ghost" size="icon" aria-label="Help"><CircleHelp /></Button>
        <Button variant="ghost" size="icon" className="notification-button" aria-label="Notifications"><Bell /><span className="notification-dot" /></Button>
        <Button variant="ghost" size="icon" aria-label="AI assistant"><Sparkles /></Button>
        <button className="header-profile" type="button" aria-label="Open profile menu"><span className="mini-avatar">MR</span><strong>Madhur Rastogi</strong><ChevronDown /></button>
        <Button variant="ghost" size="icon" className="mobile-menu" aria-label="Open menu"><Menu /></Button>
      </div>
    </header>
  );
}

function UploadCard({ title, selection, onSelect, onClear }: {
  title: string; selection: UploadSelection; onSelect: (files: File[]) => void; onClear: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const hasFile = selection.files.length > 0;
  const pickFiles = () => inputRef.current?.click();
  return (
    <div
      className={`upload-card ${hasFile ? "filled" : ""}`} role="button" tabIndex={0}
      onClick={pickFiles}
      onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") pickFiles(); }}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => { event.preventDefault(); onSelect(Array.from(event.dataTransfer.files)); }}
    >
      <input ref={inputRef} type="file" hidden multiple accept="application/pdf,image/png,image/jpeg,image/webp"
        onChange={(event) => onSelect(Array.from(event.target.files || []))} />
      {hasFile ? (
        <>
          <div className="file-icon"><FileCheck2 /></div>
          <div className="file-details"><strong title={selection.label}>{selection.label}</strong><span>{selection.files.length} file{selection.files.length === 1 ? "" : "s"} · Ready</span></div>
          <button type="button" className="clear-file" aria-label={`Remove ${title}`} onClick={(event) => { event.stopPropagation(); onClear(); }}><X /></button>
        </>
      ) : (
        <>
          <div className="upload-icon"><Upload /></div>
          <div className="upload-copy"><strong>Upload <span>{title}</span></strong><small>PDF, PNG, JPG or WebP · Max {MAX_SOURCE_UPLOAD_MB}MB</small></div>
        </>
      )}
    </div>
  );
}

function UploadScreen({ questionPaper, answerSheet, setQuestionPaper, setAnswerSheet, onStart }: {
  questionPaper: UploadSelection; answerSheet: UploadSelection;
  setQuestionPaper: (selection: UploadSelection) => void; setAnswerSheet: (selection: UploadSelection) => void;
  onStart: () => void;
}) {
  const ready = questionPaper.files.length > 0 && answerSheet.files.length > 0;
  const updateSelection = (setter: (selection: UploadSelection) => void, files: File[]) => {
    const supported = files.filter((file) => file.type === "application/pdf" || file.type.startsWith("image/"));
    if (!supported.length) { toast.error("Choose a PDF or image file."); return; }
    if (supported.reduce((sum, file) => sum + file.size, 0) > MAX_SOURCE_UPLOAD_MB * 1024 * 1024) { toast.error(`Each upload must be ${MAX_SOURCE_UPLOAD_MB}MB or smaller.`); return; }
    setter({ files: supported, label: formatFileSelection(supported) });
  };
  return (
    <main className="upload-screen">
      <div className="ambient-orb orb-one" /><div className="ambient-orb orb-two" />
      <section className="upload-panel">
        <div className="upload-heading"><h1>Upload <span>Question Paper &amp; Answer Sheets</span></h1><p>Upload both files to get started</p></div>
        <div className="scan-emblem" aria-hidden="true"><div className="scan-ring"><ScanText /></div><span className="spark spark-a" /><span className="spark spark-b" /><span className="spark spark-c" /></div>
        <div className="upload-tray">
          <UploadCard title="Question Paper" selection={questionPaper} onSelect={(files) => updateSelection(setQuestionPaper, files)} onClear={() => setQuestionPaper({ files: [], label: "" })} />
          <UploadCard title="Answer Sheet" selection={answerSheet} onSelect={(files) => updateSelection(setAnswerSheet, files)} onClear={() => setAnswerSheet({ files: [], label: "" })} />
        </div>
        <div className="mapping-action">
          <Button disabled={!ready} onClick={onStart} className="start-button" size="lg">Start Mapping <ArrowRight /></Button>
          <p>Once both files are uploaded, answers will be mapped to every question.</p>
        </div>
      </section>
    </main>
  );
}

const PROCESSING_STEPS = [
  { threshold: 8, label: "Preparing uploaded pages" },
  { threshold: 35, label: "Extracting questions in printed order" },
  { threshold: 78, label: "Locating handwritten answer regions" },
  { threshold: 96, label: "Grading and generating feedback" },
];

function ProcessingScreen({ progress, message }: { progress: number; message: string }) {
  return (
    <main className="processing-screen">
      <div className="ambient-orb orb-one" />
      <section className="processing-card">
        <div className="processing-visual"><LoaderCircle /><span>{Math.round(progress)}%</span></div>
        <div className="processing-copy"><span className="eyebrow">AI assessment mapping</span><h1>Connecting every answer to the right question</h1><p>{message}</p></div>
        <Progress value={progress} className="main-progress" />
        <div className="processing-steps">
          {PROCESSING_STEPS.map((step, index) => {
            const done = progress >= (PROCESSING_STEPS[index + 1]?.threshold ?? 100);
            const active = progress >= step.threshold && !done;
            return <div key={step.label} className={done ? "done" : active ? "active" : ""}><span>{done ? <Check /> : active ? <LoaderCircle /> : index + 1}</span><p>{step.label}</p></div>;
          })}
        </div>
      </section>
    </main>
  );
}

function statusLabel(grade: Grade | undefined, answered: boolean) {
  if (!answered) return "Unanswered";
  if (!grade) return "Mapped";
  return grade.status.replace("_", " ");
}

function QuestionsPanel({ result, selectedKey, onSelect }: { result: ResultState; selectedKey: string; onSelect: (key: string) => void }) {
  const [expanded, setExpanded] = useState<string[]>([]);
  const answerByQuestion = useMemo(() => new Map(result.answers.filter((answer) => answer.questionId).map((answer) => [answer.questionId!, answer])), [result.answers]);
  const gradeByQuestion = useMemo(() => new Map(result.grades.map((grade) => [grade.question_id, grade])), [result.grades]);
  const unmatched = result.answers.filter((answer) => !answer.questionId);
  const allKeys = [...result.questions.map((question) => `q:${question.id}`), ...unmatched.map((answer) => answer.key)];
  const allExpanded = expanded.length === allKeys.length;
  return (
    <section className="questions-panel">
      <div className="panel-heading"><div><h2>Extracted Questions</h2><p>From the uploaded question paper</p></div><Button variant="outline" size="sm" onClick={() => setExpanded(allExpanded ? [] : allKeys)}>{allExpanded ? "Collapse All" : "Expand All"}</Button></div>
      <div className="questions-scroll">
        <Accordion type="multiple" value={expanded} onValueChange={setExpanded}>
          {result.questions.map((question) => {
            const key = `q:${question.id}`;
            const answer = answerByQuestion.get(question.id);
            const grade = gradeByQuestion.get(question.id);
            const answered = Boolean(answer);
            return (
              <AccordionItem value={key} key={key} className={`question-item ${selectedKey === key ? "selected" : ""}`} onClick={() => onSelect(key)}>
                <AccordionTrigger className="question-trigger"><div className="question-summary"><span className="question-number">{question.printed_number}</span><p>{question.text}</p><div className={`question-status ${answered ? "answered" : "unanswered"}`}><span /> {statusLabel(grade, answered)}</div><span className="marks-pill">{grade ? `${grade.score} / ${grade.max_marks}` : question.max_marks ? `— / ${question.max_marks}` : "—"}</span></div></AccordionTrigger>
                <AccordionContent className="question-detail">
                  {answer ? <><div className="detail-block"><span>Student answer</span><p>{answer.transcript}</p></div>{grade && <div className="detail-block feedback"><span>AI feedback</span><p>{grade.feedback}</p></div>}<p className="mapping-confidence">Mapping confidence {Math.round(answer.confidence * 100)}%</p></> : <div className="unanswered-copy"><AlertCircle /> No corresponding answer was found anywhere in the answer sheet.</div>}
                </AccordionContent>
              </AccordionItem>
            );
          })}
          {unmatched.map((answer, index) => (
            <AccordionItem value={answer.key} key={answer.key} className={`question-item unmatched ${selectedKey === answer.key ? "selected" : ""}`} onClick={() => onSelect(answer.key)}>
              <AccordionTrigger className="question-trigger"><div className="question-summary"><span className="question-number">U{index + 1}</span><p>Unmatched handwritten response</p><div className="question-status review"><span /> Needs review</div><span className="marks-pill">—</span></div></AccordionTrigger>
              <AccordionContent className="question-detail"><div className="detail-block"><span>Detected text</span><p>{answer.transcript}</p></div><p className="mapping-confidence">{answer.mappingReason}</p></AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}

function AnswerViewer({ result, selectedKey }: { result: ResultState; selectedKey: string }) {
  const [zoom, setZoom] = useState(100);
  const selectedAnswer = useMemo(() => selectedKey.startsWith("q:") ? result.answers.find((answer) => answer.questionId === selectedKey.slice(2)) : result.answers.find((answer) => answer.key === selectedKey), [result.answers, selectedKey]);
  const selectedGrade = selectedAnswer?.questionId ? result.grades.find((grade) => grade.question_id === selectedAnswer.questionId) : undefined;
  const highlightTone = !selectedGrade
    ? "unmatched"
    : selectedGrade.score <= 0
      ? "zero"
      : selectedGrade.max_marks > 0 && selectedGrade.score >= selectedGrade.max_marks
        ? "full"
        : "partial";
  const [pageNumber, setPageNumber] = useState(selectedAnswer?.regions[0]?.page ?? 1);
  const page = result.answerPages.find((item) => item.pageNumber === pageNumber) || result.answerPages[0];
  const activeRegions = (selectedAnswer?.regions || []).filter((region) => region.page === page?.pageNumber);
  if (!page) return <div className="empty-viewer">No answer pages available.</div>;
  return (
    <section className="answer-viewer">
      <div className="viewer-toolbar">
        <div className="zoom-control"><Button variant="ghost" size="icon-sm" onClick={() => setZoom((value) => Math.max(60, value - 10))} aria-label="Zoom out"><Minus /></Button><span>{zoom}%</span><Button variant="ghost" size="icon-sm" onClick={() => setZoom((value) => Math.min(160, value + 10))} aria-label="Zoom in"><Plus /></Button></div>
        <div className="page-control"><Button variant="ghost" size="icon-sm" disabled={pageNumber <= 1} onClick={() => setPageNumber((value) => Math.max(1, value - 1))} aria-label="Previous page"><ChevronLeft /></Button><span>Page {pageNumber} of {result.answerPages.length}</span><Button variant="ghost" size="icon-sm" disabled={pageNumber >= result.answerPages.length} onClick={() => setPageNumber((value) => Math.min(result.answerPages.length, value + 1))} aria-label="Next page"><ChevronRight /></Button></div>
      </div>
      <div className="document-viewport"><div className="document-canvas" style={{ width: `${zoom}%` }}><img src={page.previewUrl} alt={`Answer sheet page ${page.pageNumber}`} />{activeRegions.map((region, index) => <div key={`${region.page}-${index}-${region.xmin}`} className={`answer-highlight highlight-${highlightTone}`} style={{ top: `${region.ymin / 10}%`, left: `${region.xmin / 10}%`, width: `${(region.xmax - region.xmin) / 10}%`, height: `${(region.ymax - region.ymin) / 10}%` }}><span>{selectedAnswer?.questionId ? `Q${selectedAnswer.questionId}` : "Unmatched"}</span></div>)}</div></div>
      <div className="viewer-footer">
        {selectedAnswer ? <><CheckCircle2 /><div><strong>{selectedAnswer.questionId ? `Answer mapped to ${selectedAnswer.questionId}` : "Unmatched response"}</strong><span>{selectedAnswer.regions.length} highlighted region{selectedAnswer.regions.length === 1 ? "" : "s"}{new Set(selectedAnswer.regions.map((region) => region.page)).size > 1 ? " across multiple pages" : ""}</span></div></> : <><AlertCircle /><div><strong>No answer detected</strong><span>This question was left unanswered.</span></div></>}
      </div>
    </section>
  );
}

function ResultsScreen({ result, selectedKey, onSelect, onReset }: { result: ResultState; selectedKey: string; onSelect: (key: string) => void; onReset: () => void }) {
  const totalScore = result.grades.reduce((sum, grade) => sum + grade.score, 0);
  const totalMarks = result.grades.reduce((sum, grade) => sum + grade.max_marks, 0);
  const answered = result.answers.filter((answer) => answer.questionId).length;
  return (
    <main className="results-screen">
      <div className="results-summary"><div><span>{result.questions.length}</span><p>Questions</p></div><div><span>{answered}</span><p>Answered</p></div><div><span>{totalScore} / {totalMarks}</span><p>AI score</p></div><Button variant="outline" size="sm" onClick={onReset}><RotateCcw /> New mapping</Button></div>
      <div className="desktop-results-grid"><QuestionsPanel result={result} selectedKey={selectedKey} onSelect={onSelect} /><AnswerViewer key={`desktop:${selectedKey}`} result={result} selectedKey={selectedKey} /></div>
      <Tabs defaultValue="questions" className="mobile-results-tabs"><TabsList className="mobile-tab-list"><TabsTrigger value="questions">Questions</TabsTrigger><TabsTrigger value="answer">Answer sheet</TabsTrigger></TabsList><TabsContent value="questions"><QuestionsPanel result={result} selectedKey={selectedKey} onSelect={onSelect} /></TabsContent><TabsContent value="answer"><AnswerViewer key={`mobile:${selectedKey}`} result={result} selectedKey={selectedKey} /></TabsContent></Tabs>
    </main>
  );
}

export default function App() {
  const [stage, setStage] = useState<AppStage>("upload");
  const [questionPaper, setQuestionPaper] = useState<UploadSelection>({ files: [], label: "" });
  const [answerSheet, setAnswerSheet] = useState<UploadSelection>({ files: [], label: "" });
  const [progress, setProgress] = useState(0);
  const [processingMessage, setProcessingMessage] = useState("Preparing your documents…");
  const [result, setResult] = useState<ResultState | null>(null);
  const [selectedKey, setSelectedKey] = useState("");
  const retainedPages = useRef<PageImage[]>([]);

  const reset = useCallback(() => {
    revokePages(retainedPages.current); retainedPages.current = [];
    setQuestionPaper({ files: [], label: "" }); setAnswerSheet({ files: [], label: "" });
    setResult(null); setSelectedKey(""); setProgress(0); setStage("upload");
  }, []);
  useEffect(() => () => revokePages(retainedPages.current), []);

  const startMapping = async () => {
    setStage("processing"); setProgress(4); setProcessingMessage("Rendering your files securely in the browser…");
    let questionPages: PageImage[] = [];
    let answerPages: PageImage[] = [];
    try {
      [questionPages, answerPages] = await Promise.all([renderUploads(questionPaper.files), renderUploads(answerSheet.files)]);
      retainedPages.current = [...questionPages, ...answerPages]; setProgress(10);
      const extractedQuestions: Question[] = [];
      for (let index = 0; index < questionPages.length; index += 1) {
        const page = questionPages[index];
        setProcessingMessage(`Extracting questions from page ${index + 1} of ${questionPages.length}…`);
        const form = new FormData(); form.append("page", page.blob, `question-page-${page.pageNumber}.jpg`); form.append("page_number", String(page.pageNumber));
        const payload = await parseApiResponse<{ questions: Question[] }>(await fetch(`${API_BASE}/api/extract/questions`, { method: "POST", body: form }));
        payload.questions.forEach((question) => extractedQuestions.push({ ...question, order: extractedQuestions.length + 1 }));
        setProgress(10 + ((index + 1) / questionPages.length) * 27);
      }
      if (!extractedQuestions.length) throw new Error("No questions could be extracted from the paper");
      const compactQuestions = extractedQuestions.map(({ id, printed_number, text, max_marks }) => ({ id, printed_number, text, max_marks }));
      const rawAnswers: DetectedAnswer[] = [];
      let previousPageContext = "";
      for (let index = 0; index < answerPages.length; index += 1) {
        const page = answerPages[index];
        setProcessingMessage(`Locating answers on page ${index + 1} of ${answerPages.length}…`);
        const form = new FormData(); form.append("page", page.blob, `answer-page-${page.pageNumber}.jpg`); form.append("page_number", String(page.pageNumber)); form.append("questions_json", JSON.stringify(compactQuestions)); form.append("previous_page_context", previousPageContext);
        const payload = await parseApiResponse<{ answers: Array<{ question_id: string | null; written_label: string | null; transcript: string; regions: Box[]; mapping_reason: string; mapping_confidence: number }> }>(await fetch(`${API_BASE}/api/extract/answers`, { method: "POST", body: form }));
        const currentBlocks = payload.answers.map((answer, answerIndex) => ({ key: `u:${page.pageNumber}:${answerIndex}`, questionId: answer.question_id, writtenLabel: answer.written_label, transcript: answer.transcript, regions: answer.regions.map((region) => ({ ...region, page: page.pageNumber })), mappingReason: answer.mapping_reason, confidence: answer.mapping_confidence }));
        rawAnswers.push(...currentBlocks);
        previousPageContext = currentBlocks.slice(-3).map((answer) => `${answer.questionId || "unmatched"}: ${answer.transcript.slice(-220)}`).join("\n");
        setProgress(37 + ((index + 1) / answerPages.length) * 43);
      }
      const mergedAnswers = mergeAnswerBlocks(rawAnswers);
      setProcessingMessage("Grading responses and preparing feedback…");
      const gradePayload = await parseApiResponse<{ results: Grade[] }>(await fetch(`${API_BASE}/api/grade`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ questions: extractedQuestions.map(({ id, text, max_marks }) => ({ id, text, max_marks })), answers: mergedAnswers.filter((answer) => answer.questionId).map((answer) => ({ question_id: answer.questionId, transcript: answer.transcript })) }) }));
      setProgress(100);
      const finished = { questions: extractedQuestions, answers: mergedAnswers, grades: gradePayload.results, answerPages };
      setResult(finished);
      const firstAnswered = extractedQuestions.find((question) => mergedAnswers.some((answer) => answer.questionId === question.id));
      setSelectedKey(`q:${firstAnswered?.id || extractedQuestions[0].id}`); setStage("results"); toast.success("Assessment mapping complete");
    } catch (error) {
      revokePages([...questionPages, ...answerPages]); retainedPages.current = [];
      toast.error(error instanceof Error ? error.message : "Assessment processing failed"); setStage("upload"); setProgress(0);
    }
  };

  return (
    <div className="app-shell">
      <AppSidebar />
      <div className="app-content">
        <AppHeader stage={stage} onBack={stage === "upload" ? () => undefined : reset} />
        {stage === "upload" && <UploadScreen questionPaper={questionPaper} answerSheet={answerSheet} setQuestionPaper={setQuestionPaper} setAnswerSheet={setAnswerSheet} onStart={startMapping} />}
        {stage === "processing" && <ProcessingScreen progress={progress} message={processingMessage} />}
        {stage === "results" && result && <ResultsScreen result={result} selectedKey={selectedKey} onSelect={setSelectedKey} onReset={reset} />}
      </div>
      <Toaster />
    </div>
  );
}
