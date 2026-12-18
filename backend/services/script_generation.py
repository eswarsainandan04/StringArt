"""String Art Manual Weaving Script & PDF Generator.

Decodes CNC G-Code (.nc files) into linear, step-by-step hand-weaving instructions
and generates an instruction manual matching commercial string art kits:
- Page 1: Centered circular string art artwork preview + Art Name + Lines count.
- Pages 2+: 12 columns x 12 rows (144 steps/page) with bold pin number on top,
  small step number on bottom, and alternating light-gray row backgrounds.
- Centered page numbering at the bottom of each page.
"""

import io
import json
import math
import os
import re
from pathlib import Path
from typing import Dict, List, Optional, Tuple, Union, Any

import cv2
import numpy as np

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfgen import canvas
from reportlab.platypus import (
    Image as RLImage,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from services.storage import storage


def find_chrome_binary() -> Optional[str]:
    """Finds standard Chrome binary executable paths across Windows, Linux, and Mac."""
    candidate_paths = [
        os.environ.get("CHROME_PATH"),
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
        os.path.expanduser(r"~\AppData\Local\Google\Chrome\Application\chrome.exe"),
        "/usr/bin/google-chrome",
        "/usr/bin/google-chrome-stable",
        "/usr/bin/chromium",
        "/usr/bin/chromium-browser",
    ]
    for p in candidate_paths:
        if p and os.path.exists(p):
            return p
    return None


def generate_string_art_html(
    sequence: List[int],
    size: int = 800,
    num_pins: int = 240,
    thickness: float = 0.16,
) -> str:
    """Generates the HTML5 canvas script to render the string art without animation,
    matching the exact visual layout and line drawing logic of StringAnimationCanvas.tsx.
    """
    seq_json = json.dumps(sequence)
    return f"""<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    * {{ margin: 0; padding: 0; box-sizing: border-box; }}
    body {{
      background: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      width: {size}px;
      height: {size}px;
      overflow: hidden;
    }}
    #artCanvas {{
      display: block;
      width: {size}px;
      height: {size}px;
    }}
  </style>
</head>
<body>
  <canvas id="artCanvas" width="{size}" height="{size}"></canvas>
  <script>
    (function() {{
      const canvas = document.getElementById('artCanvas');
      const ctx = canvas.getContext('2d');
      const size = {size};
      const numPins = {num_pins};
      const sequence = {seq_json};
      const totalLines = Math.max(0, sequence.length - 1);
      const FIXED_OPACITY = 0.98;
      const FIXED_THICKNESS = {thickness};

      // 1. Calculate Pin Coordinates
      let pins = [];
      const r = Math.max(1, size / 2 - 2);
      const cx = size / 2;
      const cy = size / 2;
      for (let i = 0; i < numPins; i++) {{
        const a = (i * 2 * Math.PI) / numPins;
        pins.push({{
          x: cx + r * Math.cos(a),
          y: cy + r * Math.sin(a)
        }});
      }}

      // 2. Redraw Base
      ctx.clearRect(0, 0, size, size);

      // White circular background
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      // Border hoop ring
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = '#3a3a55';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Pin markers
      ctx.fillStyle = '#9ca3af';
      const pR = 1.5;
      for (let p of pins) {{
        ctx.beginPath();
        ctx.arc(p.x, p.y, pR, 0, Math.PI * 2);
        ctx.fill();
      }}

      // 3. Instant string art line drawing without animation
      ctx.strokeStyle = 'rgba(0,0,0,' + FIXED_OPACITY + ')';
      ctx.lineWidth = FIXED_THICKNESS * (size / 500);

      let prevIdx = sequence[0];
      for (let i = 0; i < totalLines; i++) {{
        const nextIdx = sequence[i + 1];
        if (pins[prevIdx] && pins[nextIdx]) {{
          ctx.beginPath();
          ctx.moveTo(pins[prevIdx].x, pins[prevIdx].y);
          ctx.lineTo(pins[nextIdx].x, pins[nextIdx].y);
          ctx.stroke();
        }}
        prevIdx = nextIdx;
      }}

      // Export rendered image
      window.renderedDataUrl = canvas.toDataURL('image/png');
      document.title = 'STRING_ART_READY';
    }})();
  </script>
</body>
</html>"""


def render_string_art_image(
    sequence: List[int],
    size: int = 800,
    num_pins: int = 240,
    thickness: float = 0.16,
) -> Optional[bytes]:
    """Renders the circular string art PNG directly in Python/OpenCV (no browser/Selenium required).

    Uses supersampled rasterization matching HTML5 canvas sub-pixel line thickness
    (FIXED_THICKNESS * size / 500) so outputs render fast (~40ms, ~10MB RAM) in Docker/AWS.
    """
    if not sequence or len(sequence) < 2:
        return None

    try:
        line_width = max(0.08, float(thickness or 0.16)) * (size / 500.0)
        ss = max(2, min(6, int(round(1.0 / line_width))))
        ss_size = size * ss

        # 1. Calculate supersampled pin coordinates matching generate_string_art_html
        r = max(1.0, size / 2.0 - 2.0)
        cx = cy = size / 2.0
        r_ss = r * ss
        cx_ss = cy_ss = ss_size / 2.0

        pins_ss = [
            (
                int(round(cx_ss + r_ss * math.cos(i * 2.0 * math.pi / num_pins))),
                int(round(cy_ss + r_ss * math.sin(i * 2.0 * math.pi / num_pins))),
            )
            for i in range(num_pins)
        ]

        # 2. Draw lines onto white supersampled grayscale buffer and downsample with area averaging
        canvas_ss = np.full((ss_size, ss_size), 255, dtype=np.uint8)
        prev_idx = sequence[0]
        for idx in sequence[1:]:
            if 0 <= prev_idx < num_pins and 0 <= idx < num_pins:
                cv2.line(canvas_ss, pins_ss[prev_idx], pins_ss[idx], 0, thickness=1, lineType=cv2.LINE_8)
            prev_idx = idx

        gray = cv2.resize(canvas_ss, (size, size), interpolation=cv2.INTER_AREA)

        # 3. Compose BGRA circular frame (transparent outside hoop, white inside)
        bgra = np.empty((size, size, 4), dtype=np.uint8)
        bgra[:, :, 0] = gray
        bgra[:, :, 1] = gray
        bgra[:, :, 2] = gray
        bgra[:, :, 3] = 0

        # Anti-aliased circular alpha mask (radius r + 1 covers the 2px hoop border)
        alpha_mask = np.zeros((size, size), dtype=np.uint8)
        cv2.circle(
            alpha_mask,
            (int(round(cx)), int(round(cy))),
            int(round(r + 1.0)),
            255,
            thickness=-1,
            lineType=cv2.LINE_AA,
        )
        bgra[:, :, 3] = alpha_mask

        # Border hoop ring (#3a3a55 -> BGR: 85, 58, 58)
        cv2.circle(
            bgra,
            (int(round(cx)), int(round(cy))),
            int(round(r)),
            (85, 58, 58, 255),
            thickness=2,
            lineType=cv2.LINE_AA,
        )

        # Perimeter pin markers (#9ca3af -> BGR: 175, 163, 156, radius ~1.5px)
        shift = 4
        scale = 1 << shift
        for i in range(num_pins):
            a = i * 2.0 * math.pi / num_pins
            px = int(round((cx + r * math.cos(a)) * scale))
            py = int(round((cy + r * math.sin(a)) * scale))
            cv2.circle(
                bgra,
                (px, py),
                int(round(1.5 * scale)),
                (175, 163, 156, 255),
                thickness=-1,
                lineType=cv2.LINE_AA,
                shift=shift,
            )

        ok, encoded = cv2.imencode(".png", bgra)
        if ok:
            return encoded.tobytes()
    except Exception as e:
        print(f"[STRING ART RENDER ERROR] {e}")
    return None


class CenteredPageNumberCanvas(canvas.Canvas):
    """Two-pass canvas that prints centered page number at the bottom of each page."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self.draw_page_number()
            super().showPage()
        super().save()

    def draw_page_number(self):
        self.saveState()
        w, h = A4
        self.setFont("Helvetica", 9)
        self.setFillColor(colors.HexColor("#1F2937"))
        self.drawCentredString(w / 2.0, 24, str(self._pageNumber))
        self.restoreState()


def decode_gcode_to_steps(gcode_text: str, num_pins: int = 240) -> List[Dict[str, Union[int, str]]]:
    """Decodes G-Code into clean, 1-based physical pin steps (1 to 240).

    Uses the verified circular modulo formula:
        physical_pin = ((continuous_pin - 1) % num_pins + num_pins) % num_pins + 1
    """
    if not gcode_text:
        return []

    steps: List[Dict[str, Union[int, str]]] = []

    # Primary: Parse high-precision step comments: '; Step N: src -> dst | nails_passed=M'
    step_pattern = re.compile(
        r";\s*Step\s*(\d+):\s*(-?\d+)\s*->\s*(-?\d+)(?:\s*\|\s*nails_passed=(\d+))?",
        re.IGNORECASE,
    )

    matches = list(step_pattern.finditer(gcode_text))

    if matches:
        for m in matches:
            step_num = int(m.group(1))
            raw_from = int(m.group(2))
            raw_to = int(m.group(3))
            raw_passed = int(m.group(4)) if m.group(4) else abs(raw_to - raw_from)

            p_from = ((raw_from - 1) % num_pins + num_pins) % num_pins + 1
            p_to = ((raw_to - 1) % num_pins + num_pins) % num_pins + 1

            steps.append({
                "step": step_num,
                "from_pin": p_from,
                "to_pin": p_to,
                "nails_passed": raw_passed,
            })
    else:
        # Fallback: Parse G1 X positions
        move_pattern = re.compile(r"G1\s+F\d+\s+X(-?\d+(?:\.\d+)?)\s+Y-35", re.IGNORECASE)
        positions = [round(float(match.group(1))) for match in move_pattern.finditer(gcode_text)]

        if positions:
            current_pin = 1
            for idx, raw_to in enumerate(positions, start=1):
                p_to = ((int(raw_to) - 1) % num_pins + num_pins) % num_pins + 1
                passed = abs(p_to - current_pin)
                steps.append({
                    "step": idx,
                    "from_pin": current_pin,
                    "to_pin": p_to,
                    "nails_passed": passed,
                })
                current_pin = p_to

    return steps


def generate_manual_script_pdf(
    gcode_input: Union[str, Path],
    user_id: str,
    art_id: str,
    art_name: str = "String Art Project",
    num_pins: int = 240,
    thread_type: str = "0.16 mm",
    output_path: Optional[Union[str, Path]] = None,
    request: Optional[Any] = None,
) -> str:
    """Generates the manual hand-weaving PDF instructions matching the commercial kit format:
    - Page 1: Centered circular string art artwork preview rendered from HTML canvas + Art Name + Lines count + Page 1.
    - Pages 2+: 12 columns x 12 rows (144 steps per page), bold pin on top, step on bottom, alternating gray bars.
    - Builds entirely in memory and saves dynamically to active storage (S3 or Local).
    Returns the resolved URL.
    """
    user_id_str = str(user_id)
    clean_art_id = str(art_id)

    # 1. Resolve G-Code text
    if isinstance(gcode_input, Path) or (isinstance(gcode_input, str) and "\n" not in gcode_input and os.path.exists(gcode_input)):
        gcode_path = Path(gcode_input)
        gcode_text = gcode_path.read_text(encoding="utf-8")
    else:
        gcode_text = str(gcode_input)

    # 2. Decode G-Code into physical pin steps
    steps = decode_gcode_to_steps(gcode_text, num_pins=num_pins)
    total_steps = len(steps)

    # Build full sequence of pins to weave (1-based physical pins)
    if steps:
        pin_sequence = [steps[0]["from_pin"]] + [s["to_pin"] for s in steps]
    else:
        pin_sequence = []
    total_points = len(pin_sequence)

    # Parse thread thickness for canvas rendering
    try:
        thickness_val = float(re.findall(r"[\d.]+", str(thread_type))[0])
    except Exception:
        thickness_val = 0.16

    # 3. Initialize in-memory BytesIO buffer (zero disk pollution)
    pdf_buffer = io.BytesIO()

    # 4. Standard A4 document template with optimized margins to fit the entire page
    doc = SimpleDocTemplate(
        pdf_buffer,
        pagesize=A4,
        leftMargin=28,
        rightMargin=28,
        topMargin=32,
        bottomMargin=48,
    )

    story = []

    # 5. PAGE 1: COVER (Centered vertically)
    story.append(Spacer(1, 100))

    # Render string art image directly from G-Code steps using HTML canvas (without animation)
    pin_seq_0_based = [p - 1 for p in pin_sequence]
    img_bytes = render_string_art_image(
        pin_seq_0_based,
        size=800,
        num_pins=num_pins,
        thickness=thickness_val,
    )

    # If rendered successfully, save string art image to storage for persistence
    if img_bytes:
        try:
            storage.save_bytes(
                f"images/{user_id_str}/stringart/{clean_art_id}.png",
                img_bytes,
                content_type="image/png",
            )
        except Exception as e:
            print(f"[PDF GENERATION] Could not persist string art image: {e}")
    else:
        # Fallback: load existing canvas or original image from storage if render failed
        canvas_keys = [
            f"images/{user_id_str}/canvas/{clean_art_id}.png",
            f"images/{user_id_str}/canvas/{clean_art_id}.jpg",
        ]
        orig_key = storage.find_art_original_image(user_id_str, clean_art_id)
        if orig_key:
            canvas_keys.append(orig_key)

        for k in canvas_keys:
            b = storage.read_bytes(k)
            if b:
                img_bytes = b
                break

    if img_bytes:
        try:
            story.append(RLImage(io.BytesIO(img_bytes), width=350, height=350, hAlign="CENTER"))
        except Exception as e:
            print(f"[PDF GENERATION] Could not embed canvas preview image: {e}")
            story.append(Spacer(1, 350))
    else:
        story.append(Spacer(1, 350))

    # Spacing below circular image
    story.append(Spacer(1, 40))

    cover_style = ParagraphStyle(
        "CoverInfo",
        fontName="Helvetica",
        fontSize=13,
        leading=22,
        textColor=colors.HexColor("#111827"),
        alignment=1,  # Center
    )

    story.append(Paragraph(f"<b>Art Name :</b> {art_name}", cover_style))
    story.append(Spacer(1, 4))
    story.append(Paragraph(f"<b>Lines :</b> {total_steps}", cover_style))
    story.append(Spacer(1, 4))
    story.append(Paragraph(f"<b>Nails :</b> {num_pins}", cover_style))
    story.append(PageBreak())

    # 6. PAGES 2+: STEP-BY-STEP PIN GRID (12 columns x 12 rows = 144 steps per page)
    # Row height calibrated to 62pt so the 12 rows fit the entire page height perfectly
    cell_style = ParagraphStyle(
        "CellNum",
        fontName="Helvetica",
        alignment=1,  # Center
        spaceBefore=0,
        spaceAfter=0,
        leading=14,
    )

    STEPS_PER_PAGE = 144
    COLUMNS = 12
    ROWS_PER_PAGE = 12
    col_w = (595.27 - 56) / float(COLUMNS)  # ~44.94 pt per column
    row_h = 62.0  # 12 rows * 62pt = 744pt, perfectly filling the page

    for page_start in range(0, total_points, STEPS_PER_PAGE):
        chunk = pin_sequence[page_start : page_start + STEPS_PER_PAGE]
        table_data = []
        t_styles = [
            ("ALIGN", (0, 0), (-1, -1), "CENTER"),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("LEFTPADDING", (0, 0), (-1, -1), 1),
            ("RIGHTPADDING", (0, 0), (-1, -1), 1),
            ("TOPPADDING", (0, 0), (-1, -1), 2),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
        ]

        for r_idx in range(ROWS_PER_PAGE):
            row_items = []
            has_items = False
            for c_idx in range(COLUMNS):
                idx = r_idx * COLUMNS + c_idx
                if idx < len(chunk):
                    pin = chunk[idx]
                    step_idx = page_start + idx + 1
                    cell_html = (
                        f"<font size='12'><b>{pin}</b></font><br/>"
                        f"<font size='7.5' color='#4B5563'>{step_idx}</font>"
                    )
                    row_items.append(Paragraph(cell_html, cell_style))
                    has_items = True
                else:
                    row_items.append(Paragraph("", cell_style))

            if has_items:
                table_data.append(row_items)
                # Alternating row background: odd row indices (1, 3, 5, 7, 9, 11) get soft gray
                if r_idx % 2 == 1:
                    t_styles.append(
                        ("BACKGROUND", (0, r_idx), (-1, r_idx), colors.HexColor("#EDEDED"))
                    )

        if table_data:
            t = Table(table_data, colWidths=[col_w] * COLUMNS, rowHeights=[row_h] * len(table_data))
            t.setStyle(TableStyle(t_styles))
            story.append(t)
            story.append(PageBreak())

    # 7. Build PDF in memory with CenteredPageNumberCanvas
    doc.build(story, canvasmaker=CenteredPageNumberCanvas)
    pdf_bytes = pdf_buffer.getvalue()

    # If explicit output_path was requested, also write to disk
    if output_path:
        out_p = Path(output_path)
        out_p.parent.mkdir(parents=True, exist_ok=True)
        out_p.write_bytes(pdf_bytes)

    # Save via unified storage service (dynamically S3 cloud or Local filesystem)
    script_key = f"scripts/{user_id_str}/{clean_art_id}.pdf"
    full_url = storage.save_bytes(script_key, pdf_bytes, content_type="application/pdf", request=request)

    print(f"[PDF SCRIPT GENERATED] Saved to storage: {script_key} ({len(pdf_bytes):,} bytes | {total_steps} lines | {total_points} pin points)")
    return full_url
