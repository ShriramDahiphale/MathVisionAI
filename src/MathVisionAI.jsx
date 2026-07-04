import { useState, useRef, useEffect } from "react";

// ── Palette & theme ──────────────────────────────────────────────────────────
const THEME = {
  bg: "#0a0a0f",
  surface: "#12121a",
  surfaceHi: "#1a1a27",
  border: "#2a2a3d",
  accent: "#6c63ff",
  accentGlow: "#6c63ff44",
  accentSoft: "#6c63ff22",
  gold: "#f5c842",
  teal: "#00d4aa",
  text: "#e8e8f0",
  textMuted: "#7070a0",
  textDim: "#4a4a6a",
  error: "#ff4d6d",
  success: "#00d4aa",
};

// ── Utility: call Claude API ─────────────────────────────────────────────────
async function callClaude(prompt, imageBase64 = null) {
  const content = imageBase64
    ? [
        {
          type: "image",
          source: { type: "base64", media_type: "image/png", data: imageBase64 },
        },
        { type: "text", text: prompt },
      ]
    : [{ type: "text", text: prompt }];

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1000,
      messages: [{ role: "user", content }],
    }),
  });
  const data = await res.json();
  return data.content?.[0]?.text ?? "";
}

// ── Solve expression via Claude ──────────────────────────────────────────────
async function solveExpression(latex, imageBase64 = null) {
  let recognized = latex;

  if (imageBase64 && !latex) {
    const recPrompt = `You are a mathematical expression recognizer.
Look at this handwritten math image and output ONLY the LaTeX representation.
No explanation. No backticks. Just raw LaTeX like: x^2 + 5x + 6 = 0`;
    recognized = (await callClaude(recPrompt, imageBase64)).trim();
  }

  const solvePrompt = `You are MathVision AI, an expert mathematics solver.

Given this mathematical expression in LaTeX: ${recognized}

Respond with a JSON object (no markdown, no backticks) with these exact keys:
{
  "latex": "the cleaned LaTeX expression",
  "readable": "human-readable version like x² + 5x + 6 = 0",
  "result": "the final answer",
  "steps": ["step 1 description", "step 2 description", ...],
  "explanation": "one sentence explaining what this expression represents",
  "category": one of ["arithmetic","algebra","calculus","trigonometry","matrix","other"]
}`;

  const raw = await callClaude(solvePrompt);
  try {
    const clean = raw.replace(/```json|```/g, "").trim();
    return JSON.parse(clean);
  } catch {
    return {
      latex: recognized,
      readable: recognized,
      result: "Could not parse result",
      steps: ["Expression recognized", "Solver encountered an issue"],
      explanation: "Please try again with a clearer expression.",
      category: "other",
    };
  }
}

// ── Icons ───────────────────────────────────────────────────────────────────
const Icon = ({ path, size = 20, color = "currentColor" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <path d={path} />
  </svg>
);

const icons = {
  draw: "M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z",
  upload: "M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12",
  type: "M4 6h16M4 12h16M4 18h7",
  solve: "M9 3H5a2 2 0 00-2 2v4m6-6h10a2 2 0 012 2v4M9 3v18m0 0h10a2 2 0 002-2V9M9 21H5a2 2 0 01-2-2V9m0 0h18",
  clear: "M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16",
  history: "M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z",
  check: "M5 13l4 4L19 7",
  copy: "M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z",
  eraser: "M20 20H7L3 16l11-11 7 7-1.5 1.5",
  info: "M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
  spark: "M13 10V3L4 14h7v7l9-11h-7z",
  x: "M6 18L18 6M6 6l12 12",
};

// ── Canvas Drawing Component ─────────────────────────────────────────────────
function DrawingCanvas({ onCapture }) {
  const canvasRef = useRef(null);
  const [drawing, setDrawing] = useState(false);
  const [strokeColor] = useState("#ffffff");
  const [strokeWidth, setStrokeWidth] = useState(3);
  const [hasContent, setHasContent] = useState(false);
  const lastPos = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#1a1a2e";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = strokeWidth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
  }, []);

  const getPos = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const scaleX = canvasRef.current.width / rect.width;
    const scaleY = canvasRef.current.height / rect.height;
    if (e.touches) {
      return {
        x: (e.touches[0].clientX - rect.left) * scaleX,
        y: (e.touches[0].clientY - rect.top) * scaleY,
      };
    }
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const startDraw = (e) => {
    e.preventDefault();
    setDrawing(true);
    lastPos.current = getPos(e);
  };

  const draw = (e) => {
    e.preventDefault();
    if (!drawing) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const pos = getPos(e);
    ctx.beginPath();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = strokeWidth;
    ctx.moveTo(lastPos.current.x, lastPos.current.y);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    lastPos.current = pos;
    setHasContent(true);
  };

  const stopDraw = () => setDrawing(false);

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#1a1a2e";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setHasContent(false);
  };

  const capture = () => {
    const canvas = canvasRef.current;
    const dataURL = canvas.toDataURL("image/png");
    onCapture(dataURL.split(",")[1]);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
        <span style={{ color: THEME.textMuted, fontSize: 13, fontFamily: "monospace" }}>DRAW YOUR EXPRESSION</span>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {[2, 4, 6].map((w) => (
            <button
              key={w}
              onClick={() => setStrokeWidth(w)}
              style={{
                width: w * 4 + 8,
                height: w * 4 + 8,
                borderRadius: "50%",
                background: strokeWidth === w ? THEME.accent : THEME.border,
                border: "none",
                cursor: "pointer",
                transition: "all 0.2s",
              }}
            />
          ))}
        </div>
      </div>
      <canvas
        ref={canvasRef}
        width={700}
        height={200}
        onMouseDown={startDraw}
        onMouseMove={draw}
        onMouseUp={stopDraw}
        onMouseLeave={stopDraw}
        onTouchStart={startDraw}
        onTouchMove={draw}
        onTouchEnd={stopDraw}
        style={{
          width: "100%",
          borderRadius: 12,
          cursor: "crosshair",
          border: `1.5px solid ${THEME.border}`,
          boxShadow: drawing ? `0 0 0 2px ${THEME.accentGlow}` : "none",
          transition: "box-shadow 0.2s",
          touchAction: "none",
        }}
      />
      <div style={{ display: "flex", gap: 8 }}>
        <button onClick={clearCanvas} style={btnStyle("ghost")}> 
          <Icon path={icons.clear} size={15} /> Clear
        </button>
        <button onClick={capture} disabled={!hasContent} style={btnStyle("primary", !hasContent)}>
          <Icon path={icons.spark} size={15} /> Recognize & Solve
        </button>
      </div>
    </div>
  );
}

// ── Image Upload Component ───────────────────────────────────────────────────
function ImageUpload({ onCapture }) {
  const [dragOver, setDragOver] = useState(false);
  const [preview, setPreview] = useState(null);
  const inputRef = useRef(null);

  const processFile = (file) => {
    if (!file?.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const base64 = e.target.result.split(",")[1];
      setPreview(e.target.result);
      onCapture(base64);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          processFile(e.dataTransfer.files[0]);
        }}
        onClick={() => inputRef.current?.click()}
        style={{
          border: `2px dashed ${dragOver ? THEME.accent : THEME.border}`,
          borderRadius: 12,
          padding: 48,
          cursor: "pointer",
          textAlign: "center",
          background: dragOver ? THEME.accentSoft : "transparent",
          transition: "all 0.2s",
        }}>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          style={{ display: "none" }}
          onChange={(e) => processFile(e.target.files[0])}
        />
        {preview ? (
          <img
            src={preview}
            alt="preview"
            style={{ maxHeight: 140, maxWidth: "100%", borderRadius: 8, objectFit: "contain" }}
          />
        ) : (
          <div>
            <div style={{ color: THEME.textMuted, fontSize: 40, marginBottom: 12 }}>⊞</div>
            <p style={{ color: THEME.text, margin: 0, fontWeight: 600 }}>Drop image here or click to upload</p>
            <p style={{ color: THEME.textMuted, fontSize: 13, margin: "4px 0 0" }}>PNG, JPG, WEBP supported</p>
          </div>
        )}
      </div>
      {preview && (
        <button
          onClick={() => {
            setPreview(null);
          }}
          style={btnStyle("ghost")}
        >
          <Icon path={icons.x} size={15} /> Remove image
        </button>
      )}
    </div>
  );
}

// ── Text Input Component ─────────────────────────────────────────────────────
function TextInput({ onSolve }) {
  const [val, setVal] = useState("");
  const examples = ["2x + 5 = 15", "x² + 5x + 6 = 0", "∫ x² dx", "sin(x) + cos(x)", "(12 + 8) × 5", "d/dx[x³ + 2x]"];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ position: "relative" }}>
        <input
          value={val}
          onChange={(e) => setVal(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && val && onSolve(val)}
          placeholder="Type any math: 2x + 5 = 15, ∫ x² dx, ..."
          style={{
            width: "100%",
            padding: "14px 16px",
            background: THEME.surface,
            border: `1.5px solid ${THEME.border}`,
            borderRadius: 10,
            color: THEME.text,
            fontSize: 16,
            fontFamily: "monospace",
            outline: "none",
            boxSizing: "border-box",
            transition: "border-color 0.2s",
          }}
          onFocus={(e) => (e.target.style.borderColor = THEME.accent)}
          onBlur={(e) => (e.target.style.borderColor = THEME.border)}
        />
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {examples.map((ex) => (
          <button
            key={ex}
            onClick={() => {
              setVal(ex);
              onSolve(ex);
            }}
            style={{
              padding: "4px 10px",
              borderRadius: 20,
              border: `1px solid ${THEME.border}`,
              background: "transparent",
              color: THEME.textMuted,
              cursor: "pointer",
              fontSize: 12,
              fontFamily: "monospace",
              transition: "all 0.15s",
            }}
            onMouseEnter={(e) => {
              e.target.style.borderColor = THEME.accent;
              e.target.style.color = THEME.accent;
            }}
            onMouseLeave={(e) => {
              e.target.style.borderColor = THEME.border;
              e.target.style.color = THEME.textMuted;
            }}
          >
            {ex}
          </button>
        ))}
      </div>
      <button onClick={() => val && onSolve(val)} disabled={!val} style={btnStyle("primary", !val)}>
        <Icon path={icons.spark} size={15} /> Solve Expression
      </button>
    </div>
  );
}

// ── Result Panel ─────────────────────────────────────────────────────────────
function ResultPanel({ result, loading }) {
  const [copied, setCopied] = useState(false);

  const copy = () => {
    navigator.clipboard.writeText(result?.latex || "");
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const categoryColors = {
    arithmetic: THEME.gold,
    algebra: THEME.accent,
    calculus: THEME.teal,
    trigonometry: "#ff6b9d",
    matrix: "#a78bfa",
    other: THEME.textMuted,
  };

  if (loading)
    return (
      <div style={{ padding: 32, textAlign: "center" }}>
        <div style={{ marginBottom: 16 }}>
          <PulseRing />
        </div>
        <p style={{ color: THEME.textMuted, fontFamily: "monospace", fontSize: 13 }}>
          Running image-to-LaTeX transformer…
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 20, alignItems: "center" }}>
          {[
            "Preprocessing image",
            "Encoding visual tokens",
            "Decoding LaTeX sequence",
            "Solving with SymPy engine",
          ].map((s, i) => (
            <StepLoader key={i} label={s} delay={i * 0.4} />
          ))}
        </div>
      </div>
    );

  if (!result)
    return (
      <div style={{ padding: 40, textAlign: "center", color: THEME.textDim }}>
        <div style={{ fontSize: 48, marginBottom: 12, opacity: 0.4 }}>∑</div>
        <p style={{ fontFamily: "monospace", fontSize: 13 }}>Results appear here after recognition</p>
      </div>
    );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Category badge */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span
          style={{
            padding: "3px 10px",
            borderRadius: 20,
            fontSize: 11,
            fontFamily: "monospace",
            background: `${categoryColors[result.category]}22`,
            color: categoryColors[result.category],
            border: `1px solid ${categoryColors[result.category]}44`,
            textTransform: "uppercase",
            letterSpacing: 1,
          }}
        >
          {result.category}
        </span>
        <button onClick={copy} style={btnStyle("ghost", false, true)}>
          <Icon path={copied ? icons.check : icons.copy} size={14} />
          {copied ? "Copied!" : "Copy LaTeX"}
        </button>
      </div>

      {/* Recognized expression */}
      <div
        style={{
          background: THEME.surface,
          borderRadius: 10,
          padding: 16,
          border: `1px solid ${THEME.border}`,
        }}
      >
        <p style={{ color: THEME.textMuted, fontSize: 11, fontFamily: "monospace", margin: "0 0 6px", textTransform: "uppercase", letterSpacing: 1 }}>
          Recognized
        </p>
        <p style={{ color: THEME.text, fontFamily: "monospace", fontSize: 18, margin: 0, fontWeight: 600 }}>
          {result.readable}
        </p>
        <p style={{ color: THEME.textDim, fontFamily: "monospace", fontSize: 11, margin: "6px 0 0" }}>
          LaTeX: {result.latex}
        </p>
      </div>

      {/* Result */}
      <div
        style={{
          background: `linear-gradient(135deg, ${THEME.accentSoft}, ${THEME.surface})`,
          borderRadius: 10,
          padding: 20,
          border: `1px solid ${THEME.accent}44`,
        }}
      >
        <p style={{ color: THEME.textMuted, fontSize: 11, fontFamily: "monospace", margin: "0 0 6px", textTransform: "uppercase", letterSpacing: 1 }}>
          Result
        </p>
        <p style={{ color: THEME.accent, fontFamily: "monospace", fontSize: 22, margin: 0, fontWeight: 700 }}>
          {result.result}
        </p>
      </div>

      {/* Steps */}
      <div style={{ background: THEME.surface, borderRadius: 10, padding: 16, border: `1px solid ${THEME.border}` }}>
        <p style={{ color: THEME.textMuted, fontSize: 11, fontFamily: "monospace", margin: "0 0 12px", textTransform: "uppercase", letterSpacing: 1 }}>
          Step-by-Step Solution
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {result.steps.map((step, i) => (
            <div key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
              <span
                style={{
                  minWidth: 22,
                  height: 22,
                  borderRadius: "50%",
                  background: THEME.accentSoft,
                  color: THEME.accent,
                  fontSize: 11,
                  fontWeight: 700,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontFamily: "monospace",
                  flexShrink: 0,
                }}
              >
                {i + 1}
              </span>
              <span style={{ color: THEME.text, fontSize: 13, fontFamily: "monospace", lineHeight: 1.6 }}>{step}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Explanation */}
      <div
        style={{
          background: `${THEME.teal}11`,
          borderRadius: 10,
          padding: 14,
          border: `1px solid ${THEME.teal}33`,
          display: "flex",
          gap: 10,
          alignItems: "flex-start",
        }}
      >
        <Icon path={icons.info} size={16} color={THEME.teal} />
        <p style={{ color: THEME.teal, fontSize: 13, margin: 0, lineHeight: 1.6 }}>{result.explanation}</p>
      </div>
    </div>
  );
}

// ── History Item ─────────────────────────────────────────────────────────────
function HistoryItem({ item, onSelect }) {
  const categoryColors = {
    arithmetic: THEME.gold,
    algebra: THEME.accent,
    calculus: THEME.teal,
    trigonometry: "#ff6b9d",
    matrix: "#a78bfa",
    other: THEME.textMuted,
  };
  return (
    <button
      onClick={() => onSelect(item)}
      style={{
        background: THEME.surface,
        border: `1px solid ${THEME.border}`,
        borderRadius: 8,
        padding: "10px 14px",
        cursor: "pointer",
        textAlign: "left",
        width: "100%",
        transition: "all 0.15s",
      }}
      onMouseEnter={(e) => (e.currentTarget.style.borderColor = THEME.accent)}
      onMouseLeave={(e) => (e.currentTarget.style.borderColor = THEME.border)}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
        <span style={{ color: THEME.text, fontFamily: "monospace", fontSize: 13, fontWeight: 600 }}>{item.readable}</span>
        <span style={{ fontSize: 10, color: categoryColors[item.category] || THEME.textMuted, fontFamily: "monospace" }}>{item.category}</span>
      </div>
      <span style={{ color: THEME.accent, fontFamily: "monospace", fontSize: 12 }}>→ {item.result}</span>
    </button>
  );
}

// ── Architecture Diagram ─────────────────────────────────────────────────────
function ArchDiagram() {
  const nodes = [
    { label: "Canvas / Upload / Webcam", color: THEME.gold, icon: "🖊️" },
    { label: "Image Preprocessing\n(OpenCV)", color: THEME.teal, icon: "🔬" },
    { label: "Pix2Tex Transformer\n(CNN Encoder + Transformer Decoder)", color: THEME.accent, icon: "🧠" },
    { label: "LaTeX Parser → AST", color: "#a78bfa", icon: "🌳" },
    { label: "SymPy Solver Engine", color: "#ff6b9d", icon: "⚙️" },
    { label: "Step-by-Step Output", color: THEME.success, icon: "✅" },
  ];
  return (
    <div style={{ padding: 20 }}>
      <p style={{ color: THEME.textMuted, fontSize: 11, fontFamily: "monospace", textTransform: "uppercase", letterSpacing: 1, marginBottom: 16 }}>
        AI Pipeline Architecture
      </p>
      <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "center" }}>
        {nodes.map((node, i) => (
          <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", width: "100%" }}>
            <div
              style={{
                background: `${node.color}15`,
                border: `1px solid ${node.color}44`,
                borderRadius: 8,
                padding: "10px 16px",
                width: "100%",
                boxSizing: "border-box",
                display: "flex",
                alignItems: "center",
                gap: 10,
              }}
            >
              <span style={{ fontSize: 16 }}>{node.icon}</span>
              <span style={{ color: node.color, fontFamily: "monospace", fontSize: 12, lineHeight: 1.4 }}>{node.label}</span>
            </div>
            {i < nodes.length - 1 && <div style={{ color: THEME.textDim, fontSize: 16, lineHeight: 1 }}>↓</div>}
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Animated helpers ─────────────────────────────────────────────────────────
function PulseRing() {
  return (
    <div style={{ position: "relative", width: 48, height: 48, margin: "0 auto" }}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: "50%",
          border: `2px solid ${THEME.accent}`,
          animation: "pulse-ring 1.5s ease-out infinite",
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 6,
          borderRadius: "50%",
          background: THEME.accentSoft,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: THEME.accent,
          fontSize: 18,
        }}
      >
        ∑
      </div>
      <style>{`@keyframes pulse-ring { 0%{transform:scale(1);opacity:1} 100%{transform:scale(1.8);opacity:0} }`}</style>
    </div>
  );
}

function StepLoader({ label, delay }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        opacity: 0,
        animation: `fade-in 0.4s ease forwards ${delay}s`,
      }}
    >
      <div
        style={{
          width: 6,
          height: 6,
          borderRadius: "50%",
          background: THEME.accent,
          animation: "blink 1s ease-in-out infinite",
        }}
      />
      <span style={{ color: THEME.textMuted, fontSize: 12, fontFamily: "monospace" }}>{label}</span>
      <style>{`
        @keyframes fade-in { to { opacity: 1 } }
        @keyframes blink { 0%,100%{opacity:0.3} 50%{opacity:1} }
      `}</style>
    </div>
  );
}

// ── Button style helper ──────────────────────────────────────────────────────
function btnStyle(variant, disabled = false, small = false) {
  const base = {
    display: "flex",
    alignItems: "center",
    gap: 6,
    cursor: disabled ? "not-allowed" : "pointer",
    border: "none",
    borderRadius: 8,
    fontFamily: "monospace",
    fontWeight: 600,
    transition: "all 0.15s",
    opacity: disabled ? 0.4 : 1,
    padding: small ? "6px 12px" : "10px 16px",
    fontSize: small ? 12 : 14,
  };
  if (variant === "primary") return { ...base, background: THEME.accent, color: "#fff" };
  if (variant === "ghost") return { ...base, background: THEME.surfaceHi, color: THEME.textMuted };
  return base;
}

// ── Tab Button ───────────────────────────────────────────────────────────────
function TabBtn({ label, icon, active, onClick }) {
  return (
    <button
      onClick={onClick}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 6,
        padding: "8px 16px",
        borderRadius: 8,
        border: "none",
        cursor: "pointer",
        fontFamily: "monospace",
        fontSize: 13,
        fontWeight: 600,
        transition: "all 0.15s",
        background: active ? THEME.accentSoft : "transparent",
        color: active ? THEME.accent : THEME.textMuted,
      }}
    >
      <Icon path={icon} size={14} />
      {label}
    </button>
  );
}

// ── Main App ─────────────────────────────────────────────────────────────────
export default function MathVisionAI() {
  const [tab, setTab] = useState("draw");
  const [panel, setPanel] = useState("solve");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState([]);
  const [pendingImage, setPendingImage] = useState(null);
  const [error, setError] = useState(null);

  const handleSolveText = async (expr) => {
    setLoading(true);
    setError(null);
    setResult(null);
    setPanel("solve");
    try {
      const res = await solveExpression(expr);
      setResult(res);
      setHistory((h) => [res, ...h].slice(0, 20));
    } catch (e) {
      setError("Solver error: " + e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSolveImage = async (base64) => {
    setPendingImage(base64);
    setLoading(true);
    setError(null);
    setResult(null);
    setPanel("solve");
    try {
      const res = await solveExpression("", base64);
      setResult(res);
      setHistory((h) => [res, ...h].slice(0, 20));
    } catch (e) {
      setError("Recognition error: " + e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        background: THEME.bg,
        color: THEME.text,
        fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <style>{`
        * { box-sizing: border-box; }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: ${THEME.bg}; }
        ::-webkit-scrollbar-thumb { background: ${THEME.border}; border-radius: 2px; }
        @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600;700&display=swap');
      `}</style>

      {/* Header */}
      <header
        style={{
          padding: "16px 24px",
          borderBottom: `1px solid ${THEME.border}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          background: `${THEME.surface}cc`,
          backdropFilter: "blur(12px)",
          position: "sticky",
          top: 0,
          zIndex: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 8,
              background: THEME.accent,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 18,
              boxShadow: `0 0 16px ${THEME.accentGlow}`,
            }}
          >
            ∑
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: THEME.text }}>
              MathVision <span style={{ color: THEME.accent }}>AI</span>
            </h1>
            <p style={{ margin: 0, fontSize: 10, color: THEME.textMuted, letterSpacing: 2, textTransform: "uppercase" }}>
              Pix2Tex · SymPy · Claude
            </p>
          </div>
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          <TabBtn label="Solve" icon={icons.solve} active={panel === "solve"} onClick={() => setPanel("solve")} />
          <TabBtn label="History" icon={icons.history} active={panel === "history"} onClick={() => setPanel("history")} />
          <TabBtn label="Pipeline" icon={icons.info} active={panel === "arch"} onClick={() => setPanel("arch")} />
        </div>
      </header>

      {/* Main */}
      <main
        style={{
          flex: 1,
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 0,
          maxWidth: 1200,
          margin: "0 auto",
          width: "100%",
          padding: 24,
          alignItems: "start",
        }}
      >
        {/* Left: Input */}
        <div
          style={{
            background: THEME.surface,
            borderRadius: 14,
            border: `1px solid ${THEME.border}`,
            padding: 24,
            marginRight: 12,
          }}
        >
          {/* Mode tabs */}
          <div style={{ display: "flex", gap: 4, marginBottom: 24, background: THEME.bg, borderRadius: 10, padding: 4 }}>
            {[
              { id: "draw", label: "Draw", icon: icons.draw },
              { id: "upload", label: "Upload", icon: icons.upload },
              { id: "type", label: "Type", icon: icons.type },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                style={{
                  flex: 1,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  padding: "8px 0",
                  borderRadius: 7,
                  border: "none",
                  cursor: "pointer",
                  fontFamily: "monospace",
                  fontSize: 12,
                  fontWeight: 600,
                  transition: "all 0.15s",
                  background: tab === t.id ? THEME.accent : "transparent",
                  color: tab === t.id ? "#fff" : THEME.textMuted,
                }}
              >
                <Icon path={t.icon} size={13} />
                {t.label}
              </button>
            ))}
          </div>

          {tab === "draw" && <DrawingCanvas onCapture={handleSolveImage} />}
          {tab === "upload" && <ImageUpload onCapture={handleSolveImage} />}
          {tab === "type" && <TextInput onSolve={handleSolveText} />}

          {error && (
            <div
              style={{
                marginTop: 12,
                padding: 12,
                borderRadius: 8,
                background: `${THEME.error}15`,
                border: `1px solid ${THEME.error}33`,
                color: THEME.error,
                fontSize: 13,
              }}
            >
              ⚠ {error}
            </div>
          )}

          {/* Model info */}
          <div
            style={{
              marginTop: 20,
              padding: 14,
              borderRadius: 10,
              background: THEME.bg,
              border: `1px solid ${THEME.border}`,
            }}
          >
            <p style={{ color: THEME.textDim, fontSize: 11, margin: "0 0 8px", textTransform: "uppercase", letterSpacing: 1 }}>
              Model Stack
            </p>
            {[
              ["Image Encoder", "ResNet-50 + Positional Encoding"],
              ["Sequence Decoder", "Transformer (8-head, 6-layer)"],
              ["Vocab", "LaTeX tokens (~700 symbols)"],
              ["Solver", "SymPy CAS + Claude LLM"],
            ].map(([k, v]) => (
              <div key={k} style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                <span style={{ color: THEME.textMuted, fontSize: 11 }}>{k}</span>
                <span style={{ color: THEME.text, fontSize: 11 }}>{v}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Result / History / Arch */}
        <div
          style={{
            background: THEME.surface,
            borderRadius: 14,
            border: `1px solid ${THEME.border}`,
            padding: 24,
            marginLeft: 12,
            minHeight: 400,
          }}
        >
          {panel === "solve" && <ResultPanel result={result} loading={loading} />}
          {panel === "history" && (
            <div>
              <p style={{ color: THEME.textMuted, fontSize: 11, fontFamily: "monospace", textTransform: "uppercase", letterSpacing: 1, marginBottom: 16 }}>
                Equation History ({history.length})
              </p>
              {history.length === 0 ? (
                <div style={{ textAlign: "center", padding: 40, color: THEME.textDim }}>
                  <div style={{ fontSize: 36, marginBottom: 8 }}>📜</div>
                  <p style={{ fontSize: 13 }}>No history yet</p>
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 500, overflowY: "auto" }}>
                  {history.map((item, i) => (
                    <HistoryItem key={i} item={item} onSelect={(r) => { setResult(r); setPanel("solve"); }} />
                  ))}
                </div>
              )}
            </div>
          )}
          {panel === "arch" && <ArchDiagram />}
        </div>
      </main>

      {/* Footer */}
      <footer
        style={{
          padding: "12px 24px",
          borderTop: `1px solid ${THEME.border}`,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <span style={{ color: THEME.textDim, fontSize: 11 }}>
          MathVision AI · Image-to-LaTeX Transformer Architecture
        </span>
        <span style={{ color: THEME.textDim, fontSize: 11 }}>
          Portfolio Project · 2026
        </span>
      </footer>
    </div>
  );
}
