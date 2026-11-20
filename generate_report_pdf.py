import os
import sys
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.units import mm
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
    PageBreak,
    KeepTogether,
    HRFlowable,
)
from reportlab.pdfgen import canvas

# ─────────────────────────────────────────────────────────────────────────────
# Numbered Canvas for Two-Pass Dynamic Page Numbering & Running Headers
# ─────────────────────────────────────────────────────────────────────────────
class NumberedCanvas(canvas.Canvas):
    def __init__(self, *args, **kwargs):
        super(NumberedCanvas, self).__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self.draw_page_decorations(num_pages)
            super(NumberedCanvas, self).showPage()
        super(NumberedCanvas, self).save()

    def draw_page_decorations(self, total_pages):
        self.saveState()
        # Suppress headers/footers on cover page (page 1)
        if self._pageNumber > 1:
            # Header
            self.setFont("Helvetica-Bold", 8)
            self.setFillColor(colors.HexColor("#0284c7"))
            self.drawString(18 * mm, 287 * mm, "kyraAI PLATFORM")
            self.setFont("Helvetica", 8)
            self.setFillColor(colors.HexColor("#64748b"))
            self.drawRightString(192 * mm, 287 * mm, "Chapter 3: System Analysis & Software Requirements Specification")
            
            self.setStrokeColor(colors.HexColor("#e2e8f0"))
            self.setLineWidth(0.6)
            self.line(18 * mm, 284 * mm, 192 * mm, 284 * mm)

            # Footer
            self.setStrokeColor(colors.HexColor("#e2e8f0"))
            self.setLineWidth(0.6)
            self.line(18 * mm, 15 * mm, 192 * mm, 15 * mm)

            self.setFont("Helvetica", 8)
            self.setFillColor(colors.HexColor("#64748b"))
            self.drawString(18 * mm, 11 * mm, "Graduation Project Thesis • Software Engineering Technical Report")
            page_str = f"Page {self._pageNumber} of {total_pages}"
            self.drawRightString(192 * mm, 11 * mm, page_str)
        self.restoreState()


def build_pdf(filename="kyraAI_System_Analysis_and_Requirements_Report.pdf"):
    doc = SimpleDocTemplate(
        filename,
        pagesize=A4,
        leftMargin=18 * mm,
        rightMargin=18 * mm,
        topMargin=20 * mm,
        bottomMargin=20 * mm,
    )

    styles = getSampleStyleSheet()

    # Custom Palette
    c_primary = colors.HexColor("#0f172a")      # Slate 900
    c_accent = colors.HexColor("#0284c7")       # Cyan 600
    c_darkcyan = colors.HexColor("#0369a1")     # Sky 700
    c_ice_bg = colors.HexColor("#f0f9ff")       # Ice blue 50
    c_border = colors.HexColor("#cbd5e1")       # Slate 300
    c_body = colors.HexColor("#1e293b")         # Slate 800
    c_muted = colors.HexColor("#475569")        # Slate 600
    c_white = colors.HexColor("#ffffff")
    c_light_slate = colors.HexColor("#f8fafc")

    # Typography Styles
    title_style = ParagraphStyle(
        "CoverTitle",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=24,
        leading=28,
        textColor=c_primary,
        alignment=0,
        spaceAfter=6,
    )

    subtitle_style = ParagraphStyle(
        "CoverSubtitle",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=12,
        leading=16,
        textColor=c_accent,
        alignment=0,
        spaceAfter=15,
    )

    meta_style = ParagraphStyle(
        "CoverMeta",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9,
        leading=13,
        textColor=c_muted,
        spaceAfter=4,
    )

    h1_style = ParagraphStyle(
        "Heading1_Custom",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=15,
        leading=18,
        textColor=c_primary,
        spaceBefore=14,
        spaceAfter=6,
        keepWithNext=True,
    )

    h2_style = ParagraphStyle(
        "Heading2_Custom",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=12,
        leading=15,
        textColor=c_darkcyan,
        spaceBefore=10,
        spaceAfter=4,
        keepWithNext=True,
    )

    h3_style = ParagraphStyle(
        "Heading3_Custom",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=10,
        leading=13,
        textColor=c_primary,
        spaceBefore=8,
        spaceAfter=3,
        keepWithNext=True,
    )

    body_style = ParagraphStyle(
        "Body_Custom",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9,
        leading=13,
        textColor=c_body,
        spaceAfter=5,
    )

    body_bold = ParagraphStyle(
        "BodyBold_Custom",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=9,
        leading=13,
        textColor=c_body,
    )

    bullet_style = ParagraphStyle(
        "Bullet_Custom",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9,
        leading=13,
        textColor=c_body,
        leftIndent=12,
        firstLineIndent=-8,
        spaceAfter=3,
    )

    table_header_style = ParagraphStyle(
        "TableHeader",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=8.5,
        leading=11,
        textColor=c_white,
        alignment=0,
    )

    table_cell_style = ParagraphStyle(
        "TableCell",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=8,
        leading=11,
        textColor=c_body,
    )

    table_cell_bold = ParagraphStyle(
        "TableCellBold",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=8,
        leading=11,
        textColor=c_primary,
    )

    toc_item_style = ParagraphStyle(
        "TOCItem",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9.5,
        leading=15,
        textColor=c_body,
    )

    callout_style = ParagraphStyle(
        "CalloutText",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=8.5,
        leading=12,
        textColor=c_body,
    )

    story = []

    # ─────────────────────────────────────────────────────────────────────────
    # COVER / HEADER BANNER
    # ─────────────────────────────────────────────────────────────────────────
    banner_data = [
        [
            Paragraph("<b>kyraAI PLATFORM</b> — GRADUATION PROJECT REPORT", table_header_style),
            Paragraph("<b>CHAPTER 3: SYSTEM SPECIFICATION</b>", table_header_style),
        ]
    ]
    banner_table = Table(banner_data, colWidths=[110 * mm, 64 * mm])
    banner_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), c_primary),
        ('PADDING', (0, 0), (-1, -1), 6),
        ('ALIGN', (1, 0), (1, 0), 'RIGHT'),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
    ]))
    story.append(banner_table)
    story.append(Spacer(1, 10))

    story.append(Paragraph("System Analysis & Software Requirements Specification", title_style))
    story.append(Paragraph("Unified Agile Sprint Management, Interactive Task-to-File Coupling, and The Control Tree Git Topology", subtitle_style))

    meta_table_data = [
        [
            Paragraph("<b>Project Title:</b> kyraAI (SmartCampus Engineering Workspace)", meta_style),
            Paragraph("<b>Academic Scope:</b> Graduation Project / Thesis", meta_style),
        ],
        [
            Paragraph("<b>Author / Role:</b> Mohammed Badr (Frontend & Systems Engineer)", meta_style),
            Paragraph("<b>Date & Version:</b> November 2026 • v2.0 (Verified)", meta_style),
        ],
        [
            Paragraph("<b>Tech Stack:</b> React 19, Tailwind CSS, Framer Motion, Node.js, Prisma, Socket.io, Ollama & Gemini", meta_style),
            Paragraph("<b>Design Language:</b> Monochromatic Icy Frosted Glassmorphism", meta_style),
        ],
    ]
    meta_table = Table(meta_table_data, colWidths=[95 * mm, 79 * mm])
    meta_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), c_ice_bg),
        ('BOX', (0, 0), (-1, -1), 0.8, c_accent),
        ('INNERGRID', (0, 0), (-1, -1), 0.4, c_border),
        ('PADDING', (0, 0), (-1, -1), 5),
    ]))
    story.append(meta_table)
    story.append(Spacer(1, 12))

    # ─────────────────────────────────────────────────────────────────────────
    # TABLE OF CONTENTS (EXACT MATCH TO UPLOADED IMAGE)
    # ─────────────────────────────────────────────────────────────────────────
    story.append(Paragraph("<b>Table of Contents (Chapter 3 Structure)</b>", h2_style))
    
    toc_data = [
        [Paragraph("<b>3.2 Analysis and limitations of existing system</b>", toc_item_style), Paragraph(". . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .", toc_item_style), Paragraph("<b>16</b>", toc_item_style)],
        [Paragraph("<b>3.3 Need for new system</b>", toc_item_style), Paragraph(". . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .", toc_item_style), Paragraph("<b>17</b>", toc_item_style)],
        [Paragraph("<b>3.4 Analysis of new system</b>", toc_item_style), Paragraph(". . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .", toc_item_style), Paragraph("<b>17</b>", toc_item_style)],
        [Paragraph("&nbsp;&nbsp;&nbsp;&nbsp;<b>3.4.1 User Requirements</b>", toc_item_style), Paragraph(". . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .", toc_item_style), Paragraph("16", toc_item_style)],
        [Paragraph("&nbsp;&nbsp;&nbsp;&nbsp;<b>3.4.2 System Requirements</b>", toc_item_style), Paragraph(". . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .", toc_item_style), Paragraph("18", toc_item_style)],
        [Paragraph("&nbsp;&nbsp;&nbsp;&nbsp;<b>3.4.3 Domain Requirements</b>", toc_item_style), Paragraph(". . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .", toc_item_style), Paragraph("20", toc_item_style)],
        [Paragraph("&nbsp;&nbsp;&nbsp;&nbsp;<b>3.4.4 Functional Requirements</b>", toc_item_style), Paragraph(". . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .", toc_item_style), Paragraph("21", toc_item_style)],
        [Paragraph("&nbsp;&nbsp;&nbsp;&nbsp;<b>3.4.5 Non-Functional Requirements</b>", toc_item_style), Paragraph(". . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .", toc_item_style), Paragraph("27", toc_item_style)],
        [Paragraph("<b>3.5 Advantages of new system</b>", toc_item_style), Paragraph(". . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . . .", toc_item_style), Paragraph("<b>26</b>", toc_item_style)],
    ]
    toc_table = Table(toc_data, colWidths=[68 * mm, 94 * mm, 12 * mm])
    toc_table.setStyle(TableStyle([
        ('ALIGN', (2, 0), (2, -1), 'RIGHT'),
        ('PADDING', (0, 0), (-1, -1), 2),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
    ]))
    story.append(toc_table)
    story.append(Spacer(1, 14))
    story.append(HRFlowable(width="100%", thickness=0.8, color=c_border, spaceBefore=4, spaceAfter=10))

    # ─────────────────────────────────────────────────────────────────────────
    # SECTION: MASTER INTEGRATED FEATURES INVENTORY
    # ─────────────────────────────────────────────────────────────────────────
    story.append(Paragraph("1. Master Inventory of Integrated Platform Features", h1_style))
    story.append(Paragraph(
        "The kyraAI platform is an AI-augmented software engineering workspace that unifies agile sprint execution, "
        "spatial code-to-task coupling, and visual version control topology into a single high-performance frosted glass interface. "
        "The table below details all features implemented and verified across the codebase:",
        body_style
    ))

    feat_table_data = [
        [Paragraph("Module / Domain", table_header_style), Paragraph("Integrated Core Features", table_header_style), Paragraph("Implementation Stack", table_header_style)],
        [
            Paragraph("<b>Agile Sprint Board</b>", table_cell_bold),
            Paragraph("• 4-stage Kanban workflow (TODO, IN_PROGRESS, REVIEW, DONE)<br/>• 3D Lift & Drag elevation physics with velocity tilt (Framer Motion)<br/>• Sibling card layout shift animations without rigid jumping<br/>• Water-drop landing physics with liquid surface ripple wave<br/>• Column story point aggregates, priority badges, and overdue flags", table_cell_style),
            Paragraph("React 19<br/>Framer Motion<br/>@dnd-kit/core<br/>Tailwind CSS", table_cell_style),
        ],
        [
            Paragraph("<b>Spatial Code Coupling</b>", table_cell_bold),
            Paragraph("• Interactive 'Connection Mode' on task cards<br/>• Glowing cyan SVG cubic Bézier splines connecting cards to files<br/>• Multi-connection splitting (1 task connected to N files at hub)<br/>• Magnetic snapping to file port elements (data-file-port) in tree", table_cell_style),
            Paragraph("SVG Bezier Engine<br/>ProjectFilesTree<br/>TaskFileOverlay", table_cell_style),
        ],
        [
            Paragraph("<b>The Control Tree (Git Topology)</b>", table_cell_bold),
            Paragraph("• Central Main Branch trunk line with curved Bézier fork paths<br/>• Dynamic in-app branch creation from any historical commit node<br/>• Clickable circular commit nodes with pulse glow<br/>• ControlTreeNodePanel detailing Created, Updated, Modified files<br/>• Branch-aware commit authoring with task auto-resolution", table_cell_style),
            Paragraph("CommitHistory<br/>TreeNodePanel<br/>Git Commit API<br/>Prisma Models", table_cell_style),
        ],
        [
            Paragraph("<b>Dual AI Intelligence</b>", table_cell_bold),
            Paragraph("• Live switcher between local Ollama LLMs and Google Gemini API<br/>• Automated feature-to-task decomposition with subtask generation<br/>• AI-assisted conventional commit message generation from diffs<br/>• Persistent sliding AI Copilot drawer for codebase QA", table_cell_style),
            Paragraph("Ollama (llama3.2)<br/>Gemini 1.5/2.5 Flash<br/>Express AI Service", table_cell_style),
        ],
        [
            Paragraph("<b>Workspace Ingestion & Theming</b>", table_cell_bold),
            Paragraph("• Top navigation File menu (Open File / Open Folder)<br/>• Native File System Access API integration with recursive parsing<br/>• 3-theme frosted glass engine (Icy Cool, Mist Frost, True Dark #0a0a0a)<br/>• Monochromatic cool palette with zero warm-color pollution", table_cell_style),
            Paragraph("File Access API<br/>ThemeContext<br/>Vite 6 Bundler", table_cell_style),
        ],
        [
            Paragraph("<b>Team Real-Time & Analytics</b>", table_cell_bold),
            Paragraph("• Multi-user live synchronization of cards, commits, and state<br/>• Collaborative team channel chat with markdown formatting<br/>• Gantt timeline calendar tracking delivery schedules<br/>• Velocity burn-up analytics and member allocation charts", table_cell_style),
            Paragraph("Socket.io (WebSockets)<br/>JWT Auth & RBAC<br/>SQLite / PostgreSQL", table_cell_style),
        ],
    ]
    feat_table = Table(feat_table_data, colWidths=[38 * mm, 104 * mm, 32 * mm])
    feat_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), c_primary),
        ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('GRID', (0, 0), (-1, -1), 0.5, c_border),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [c_white, c_light_slate]),
        ('PADDING', (0, 0), (-1, -1), 4),
    ]))
    story.append(feat_table)
    story.append(Spacer(1, 14))

    # ─────────────────────────────────────────────────────────────────────────
    # 3.2 ANALYSIS AND LIMITATIONS OF EXISTING SYSTEMS
    # ─────────────────────────────────────────────────────────────────────────
    story.append(Paragraph("3.2 Analysis and Limitations of Existing Systems", h1_style))
    story.append(Paragraph(
        "Current software development workflows force engineering teams to operate across isolated software silos. "
        "Agile tracking occurs in Jira or Trello, code repositories reside on GitHub or GitLab, version control branching is "
        "managed via command-line terminals, and team communications take place in Slack. "
        "This fragmented ecosystem suffers from severe operational bottlenecks:",
        body_style
    ))

    limitations = [
        ("The Cognitive Context-Switching Trap", "Developers switch windows dozens of times per hour between ticket boards, code files, Git logs, and communication channels. Research in developer productivity indicates that recovering from an interrupted context costs up to 15–20 minutes of focus, leading to a measurable 25% decrease in sprint velocity."),
        ("Semantic Decoupling Between Tasks and Code", "Traditional project management tools treat task tickets as passive text containers completely disconnected from the actual source code files they modify. Code reviewers and team leads must manually search through pull request diffs to understand which files fulfill a given user story."),
        ("Opaque and Rigid Version Control Topologies", "Standard Git visualizers are either abstracted away into static flat lists or hidden inside complex IDE tabs. Junior engineers struggle to comprehend branch relationships, trunk progressions, and the specific file changes contained within each commit version node."),
        ("Aesthetic Fatigue and Cluttered Interfaces", "Legacy enterprise tools feature rigid, bloated interfaces with dense forms and high visual friction. They lack responsive fluid interactions, dynamic feedback, and modern ergonomic design systems."),
        ("Context-Blind External AI Systems", "Engineering teams frequently rely on standalone browser tabs for AI assistance (such as generic ChatGPT). These tools lack direct awareness of the project's active tasks, file structure, branch state, and team velocity, requiring tedious copy-pasting of sensitive source code."),
    ]

    for title, desc in limitations:
        story.append(Paragraph(f"• <b>{title}:</b> {desc}", bullet_style))

    story.append(Spacer(1, 10))

    # ─────────────────────────────────────────────────────────────────────────
    # 3.3 NEED FOR NEW SYSTEM
    # ─────────────────────────────────────────────────────────────────────────
    story.append(Paragraph("3.3 Need for New System", h1_style))
    story.append(Paragraph(
        "To resolve the deep structural fragmentation of modern software engineering tools, there is an imperative need for "
        "an integrated workspace that unites Agile project coordination, live code architecture, version control topology, "
        "and artificial intelligence into a single ergonomic glassmorphic platform.",
        body_style
    ))
    story.append(Paragraph(
        "The <b>kyraAI</b> platform was conceived to bridge this gap through three fundamental architectural paradigms:",
        body_style
    ))

    needs = [
        ("Unified Spatial Code Coupling", "Introducing visual drag-and-connect Bézier splines directly linking task cards to repository files, guaranteeing zero ambiguity regarding which source files implement each sprint deliverable."),
        ("Living Version Control Topology ('The Control Tree')", "Transforming abstract Git branch graphs into an intuitive visual tree where the central trunk, dynamic child forks, and commit nodes are immediately inspectable on a single interactive canvas."),
        ("Embedded Dual-Engine AI Intelligence", "Providing native on-device LLMs (via Ollama) for zero-cost, private, offline sprint breakdown and commit generation, alongside cloud Gemini API for high-level reasoning, fully integrated into the task flow."),
        ("Fluid Ergonomic Design System", "Implementing high-performance 3D glassmorphic interactions with Framer Motion, elevating task cards on drag, and settling them with water-drop liquid physics to maximize developer engagement and delight."),
    ]

    for title, desc in needs:
        story.append(Paragraph(f"• <b>{title}:</b> {desc}", bullet_style))

    story.append(Spacer(1, 12))

    # ─────────────────────────────────────────────────────────────────────────
    # 3.4 ANALYSIS OF NEW SYSTEM
    # ─────────────────────────────────────────────────────────────────────────
    story.append(Paragraph("3.4 Analysis of New System", h1_style))
    story.append(Paragraph(
        "A rigorous requirements analysis was conducted to establish the operational boundaries, user interactions, "
        "domain rules, functional workflows, and non-functional quality attributes of the kyraAI platform.",
        body_style
    ))

    # 3.4.1 User Requirements
    story.append(Paragraph("3.4.1 User Requirements", h2_style))
    story.append(Paragraph(
        "User requirements specify what the system must deliver from the perspective of different project stakeholders:",
        body_style
    ))

    ur_data = [
        [Paragraph("Stakeholder Role", table_header_style), Paragraph("Core User Requirements & Responsibilities", table_header_style)],
        [
            Paragraph("<b>Software Developer / Student</b>", table_cell_bold),
            Paragraph("• Seamlessly drag and drop assigned task cards across sprint states.<br/>• Connect task cards to source code files via visual wire coupling.<br/>• Spawn feature branches, record commits, and auto-draft messages with AI.<br/>• Ingest local directory files via the top navigation File menu.<br/>• Switch between daylight and dark glass themes for ergonomic comfort.", table_cell_style),
        ],
        [
            Paragraph("<b>Tech Lead / Scrum Master</b>", table_cell_bold),
            Paragraph("• Decompose complex feature requirements into granular tasks using AI.<br/>• Supervise The Control Tree branch topology and audit commit version nodes.<br/>• Track sprint velocity, column story point allocations, and overdue tasks.<br/>• Manage project members, access roles, and assignees.", table_cell_style),
        ],
        [
            Paragraph("<b>Academic Evaluator / Supervisor</b>", table_cell_bold),
            Paragraph("• Inspect project deliverables with end-to-end traceability from task to code.<br/>• Click historical commit nodes to verify exactly which files were modified.<br/>• Review team member participation, commit histories, and velocity metrics.", table_cell_style),
        ],
    ]
    ur_table = Table(ur_data, colWidths=[50 * mm, 124 * mm])
    ur_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), c_primary),
        ('GRID', (0, 0), (-1, -1), 0.5, c_border),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [c_white, c_light_slate]),
        ('PADDING', (0, 0), (-1, -1), 4),
    ]))
    story.append(ur_table)
    story.append(Spacer(1, 10))

    # 3.4.2 System Requirements
    story.append(Paragraph("3.4.2 System Requirements", h2_style))
    story.append(Paragraph(
        "The operational deployment envelope requires specific hardware configurations and software runtime dependencies:",
        body_style
    ))

    sys_data = [
        [Paragraph("Dimension", table_header_style), Paragraph("Client Requirements (Developer)", table_header_style), Paragraph("Server / AI Host Requirements", table_header_style)],
        [
            Paragraph("<b>Processor (CPU)</b>", table_cell_bold),
            Paragraph("Dual-core 2.0 GHz or higher (Intel Core i3/i5, AMD Ryzen, Apple M1)", table_cell_style),
            Paragraph("Quad-core 2.5 GHz+ (Intel i7/Ryzen 7 or dedicated cloud VM)", table_cell_style),
        ],
        [
            Paragraph("<b>RAM</b>", table_cell_bold),
            Paragraph("4 GB minimum (8 GB recommended for fluid browser canvas)", table_cell_style),
            Paragraph("8 GB minimum; 16 GB+ recommended if hosting local Ollama LLMs", table_cell_style),
        ],
        [
            Paragraph("<b>Storage</b>", table_cell_bold),
            Paragraph("500 MB free disk space for browser caching", table_cell_style),
            Paragraph("10 GB SSD for SQLite/PostgreSQL, Node modules, and AI model weights", table_cell_style),
        ],
        [
            Paragraph("<b>Operating System</b>", table_cell_bold),
            Paragraph("Windows 10/11, macOS 12+, or Ubuntu Linux 20.04+", table_cell_style),
            Paragraph("Cross-platform (Node.js runtime on Linux, macOS, or Windows)", table_cell_style),
        ],
        [
            Paragraph("<b>Browser / Stack</b>", table_cell_bold),
            Paragraph("Chromium $\\ge 115$ (Chrome/Edge/Brave) or Safari $\\ge 16.4$", table_cell_style),
            Paragraph("Node.js $\\ge 18.18$ LTS, npm $\\ge 9$, Docker $\\ge 24$ (optional)", table_cell_style),
        ],
    ]
    sys_table = Table(sys_data, colWidths=[36 * mm, 69 * mm, 69 * mm])
    sys_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), c_primary),
        ('GRID', (0, 0), (-1, -1), 0.5, c_border),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [c_white, c_light_slate]),
        ('PADDING', (0, 0), (-1, -1), 4),
    ]))
    story.append(sys_table)
    story.append(Spacer(1, 10))

    # 3.4.3 Domain Requirements
    story.append(Paragraph("3.4.3 Domain Requirements", h2_style))
    story.append(Paragraph(
        "Domain requirements govern compliance with Software Engineering and Agile standards:",
        body_style
    ))
    domain_reqs = [
        ("Agile Scrum & Kanban Compliance", "The sprint board must implement standard Kanban state progression (Backlog -> To Do -> In Progress -> Review & QA -> Done). Story point summation must follow Fibonacci estimation scales (1, 2, 3, 5, 8, 13)."),
        ("DVCS Directed Acyclic Graph (DAG) Rules", "The Control Tree version control visualizer must strictly preserve DAG topology. Commit hashes must be deterministic, and child branch paths must explicitly anchor to an origin commit hash on the main trunk."),
        ("File Path Normalization & Integrity", "Files ingested through the local File Menu must be canonicalized into POSIX forward-slash relative paths, guaranteeing identical behavior across Windows, Linux, and macOS platforms."),
    ]
    for title, desc in domain_reqs:
        story.append(Paragraph(f"• <b>{title}:</b> {desc}", bullet_style))

    story.append(Spacer(1, 10))

    # 3.4.4 Functional Requirements
    story.append(Paragraph("3.4.4 Functional Requirements", h2_style))
    story.append(Paragraph(
        "The functional requirements (FR-01 through FR-15) define the complete functional capabilities of the kyraAI platform:",
        body_style
    ))

    fr_data = [
        [Paragraph("Req ID", table_header_style), Paragraph("Requirement Title & Subsystem", table_header_style), Paragraph("Inputs / Triggers", table_header_style), Paragraph("System Processing & Outputs", table_header_style)],
        [
            Paragraph("<b>FR-01</b>", table_cell_bold),
            Paragraph("JWT Auth & Role-Based Access Control", table_cell_style),
            Paragraph("User credentials (email, password)", table_cell_style),
            Paragraph("Bcrypt verification, signed JWT issuance, RBAC permission assignment (Developer, Lead, Admin).", table_cell_style),
        ],
        [
            Paragraph("<b>FR-02</b>", table_cell_bold),
            Paragraph("Local Workspace File Ingestion", table_cell_style),
            Paragraph("Top Nav File Menu -> 'Open Folder'", table_cell_style),
            Paragraph("Invokes File System Access API (showDirectoryPicker), traverses directory recursively, imports files to repo.", table_cell_style),
        ],
        [
            Paragraph("<b>FR-03</b>", table_cell_bold),
            Paragraph("3D Fluid Drag-and-Drop Kanban", table_cell_style),
            Paragraph("Pointer drag on SortableTaskCard", table_cell_style),
            Paragraph("Framer Motion 3D elevation, velocity tilt, @dnd-kit column collision detection, sibling layout shifts, liquid water-drop landing.", table_cell_style),
        ],
        [
            Paragraph("<b>FR-04</b>", table_cell_bold),
            Paragraph("Spatial Task-to-File Coupling", table_cell_style),
            Paragraph("Card click activates Connection Mode", table_cell_style),
            Paragraph("Calculates geometry between card edge and file port (data-file-port); renders glowing cyan SVG cubic Bézier spline.", table_cell_style),
        ],
        [
            Paragraph("<b>FR-05</b>", table_cell_bold),
            Paragraph("Multi-File Wire Splitting (1 to N)", table_cell_style),
            Paragraph("Dropping wire onto secondary files", table_cell_style),
            Paragraph("Main spline branches at an intermediate hub into clean child splines connected to all selected target files.", table_cell_style),
        ],
        [
            Paragraph("<b>FR-06</b>", table_cell_bold),
            Paragraph("The Control Tree (Git Topology)", table_cell_style),
            Paragraph("Navigation to 'The Control Tree'", table_cell_style),
            Paragraph("Renders horizontal Main Branch trunk line, fork curves, historical commit circular nodes, and branch timelines.", table_cell_style),
        ],
        [
            Paragraph("<b>FR-07</b>", table_cell_bold),
            Paragraph("Dynamic Branch Creation Engine", table_cell_style),
            Paragraph("'Create New Branch' button click", table_cell_style),
            Paragraph("Prompts branch name & origin commit; dynamically inserts new branch path underneath Main Branch with dedicated commit action.", table_cell_style),
        ],
        [
            Paragraph("<b>FR-08</b>", table_cell_bold),
            Paragraph("Commit Node File Inspector", table_cell_style),
            Paragraph("Clicking circular commit node", table_cell_style),
            Paragraph("Opens frosted glass ControlTreeNodePanel listing commit metadata and categorized modified files (Created, Updated, Modified).", table_cell_style),
        ],
        [
            Paragraph("<b>FR-09</b>", table_cell_bold),
            Paragraph("Branch-Aware Commit Authoring", table_cell_style),
            Paragraph("'Add Update / Commit' button", table_cell_style),
            Paragraph("Modal captures commit message, target branch, and changed files; creates database commit and auto-advances linked task.", table_cell_style),
        ],
        [
            Paragraph("<b>FR-10</b>", table_cell_bold),
            Paragraph("Dual-Engine AI Task Decomposition", table_cell_style),
            Paragraph("Natural language feature prompt", table_cell_style),
            Paragraph("Ollama / Gemini LLM generates structured Agile tasks with titles, descriptions, priorities, story points, and subtasks.", table_cell_style),
        ],
        [
            Paragraph("<b>FR-11</b>", table_cell_bold),
            Paragraph("AI Commit Message Generator", table_cell_style),
            Paragraph("Staged file changes & diffs", table_cell_style),
            Paragraph("Synthesizes file modifications into standardized Conventional Commit messages (feat, fix, refactor, docs).", table_cell_style),
        ],
        [
            Paragraph("<b>FR-12</b>", table_cell_bold),
            Paragraph("Real-Time WebSocket Synchronization", table_cell_style),
            Paragraph("Task drag, commit, or chat event", table_cell_style),
            Paragraph("Socket.io broadcasts event to project room; all connected clients update UI state within <100ms without refresh.", table_cell_style),
        ],
        [
            Paragraph("<b>FR-13</b>", table_cell_bold),
            Paragraph("Collaborative Team Channel Chat", table_cell_style),
            Paragraph("User message submission in chat", table_cell_style),
            Paragraph("Persists message in database and broadcasts to all active project members with timestamps and member avatars.", table_cell_style),
        ],
        [
            Paragraph("<b>FR-14</b>", table_cell_bold),
            Paragraph("Gantt Timeline Schedule View", table_cell_style),
            Paragraph("Task dates & sprint milestones", table_cell_style),
            Paragraph("Renders horizontal duration bars across calendar dates; visualizes critical delivery paths and overdue task warnings.", table_cell_style),
        ],
        [
            Paragraph("<b>FR-15</b>", table_cell_bold),
            Paragraph("3-Theme Frosted Glass Engine", table_cell_style),
            Paragraph("Theme switcher in top navbar", table_cell_style),
            Paragraph("Dynamically toggles CSS variables for Icy Cool, Mist Frost, and True Dark (#0a0a0a) modes with zero warm-color pollution.", table_cell_style),
        ],
    ]
    fr_table = Table(fr_data, colWidths=[16 * mm, 44 * mm, 42 * mm, 72 * mm])
    fr_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), c_primary),
        ('GRID', (0, 0), (-1, -1), 0.5, c_border),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [c_white, c_light_slate]),
        ('PADDING', (0, 0), (-1, -1), 3.5),
    ]))
    story.append(fr_table)
    story.append(Spacer(1, 10))

    # 3.4.5 Non-Functional Requirements
    story.append(Paragraph("3.4.5 Non-Functional Requirements", h2_style))
    story.append(Paragraph(
        "Non-functional requirements specify the performance, security, usability, and reliability criteria of the platform:",
        body_style
    ))

    nfr_data = [
        [Paragraph("Category", table_header_style), Paragraph("Metric / Target Benchmark", table_header_style), Paragraph("Architectural Guarantee & Mechanism", table_header_style)],
        [
            Paragraph("<b>NFR-01: Performance</b>", table_cell_bold),
            Paragraph("$\\ge 60\\text{ FPS}$ sustained during 3D drag & splines", table_cell_style),
            Paragraph("GPU compositing using CSS transforms and opacity; Framer Motion hardware acceleration; requestAnimationFrame spline updates.", table_cell_style),
        ],
        [
            Paragraph("<b>NFR-02: Latency</b>", table_cell_bold),
            Paragraph("$< 100\\text{ ms}$ real-time sync across sockets", table_cell_style),
            Paragraph("Binary WebSocket payloads via Socket.io with room-level broadcast optimization.", table_cell_style),
        ],
        [
            Paragraph("<b>NFR-03: Usability & A11y</b>", table_cell_bold),
            Paragraph("WCAG 2.1 AA Contrast Ratio ($\\ge 4.5:1$)", table_cell_style),
            Paragraph("High-contrast dark typography against translucent glass; soft cyan focused highlight states with zero eye strain.", table_cell_style),
        ],
        [
            Paragraph("<b>NFR-04: Security</b>", table_cell_bold),
            Paragraph("Zero plaintext credentials; JWT tokens", table_cell_style),
            Paragraph("Bcrypt password hashing (salt rounds 10); HMAC-SHA256 signed JWTs; path traversal sanitization on local folder imports.", table_cell_style),
        ],
        [
            Paragraph("<b>NFR-05: Reliability</b>", table_cell_bold),
            Paragraph("99.9% uptime; graceful AI degradation", table_cell_style),
            Paragraph("Dual AI fallback: if local Ollama daemon is offline, automatically alerts and routes requests to Gemini Cloud API.", table_cell_style),
        ],
        [
            Paragraph("<b>NFR-06: Portability</b>", table_cell_bold),
            Paragraph("100% Cross-Browser Web Standards", table_cell_style),
            Paragraph("Zero native desktop plugins required; runs on standard Chromium, WebKit, and Gecko browser engines.", table_cell_style),
        ],
    ]
    nfr_table = Table(nfr_data, colWidths=[36 * mm, 50 * mm, 88 * mm])
    nfr_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), c_primary),
        ('GRID', (0, 0), (-1, -1), 0.5, c_border),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [c_white, c_light_slate]),
        ('PADDING', (0, 0), (-1, -1), 4),
    ]))
    story.append(nfr_table)
    story.append(Spacer(1, 12))

    # ─────────────────────────────────────────────────────────────────────────
    # 3.5 ADVANTAGES OF NEW SYSTEM
    # ─────────────────────────────────────────────────────────────────────────
    story.append(Paragraph("3.5 Advantages of New System", h1_style))
    story.append(Paragraph(
        "By replacing disconnected multi-tool stacks with a unified visual engineering workspace, kyraAI delivers "
        "measurable improvements in development velocity, cognitive clarity, and codebase quality:",
        body_style
    ))

    adv_data = [
        [Paragraph("Operational Metric", table_header_style), Paragraph("Traditional Tools (Jira + GitHub + Slack)", table_header_style), Paragraph("kyraAI Unified Platform", table_header_style)],
        [
            Paragraph("<b>Context Switching Overhead</b>", table_cell_bold),
            Paragraph("High: Developers toggle between 4+ separate browser tabs and desktop apps.", table_cell_style),
            Paragraph("<b>Zero:</b> Tasks, repository files, Git branch tree, and AI live in one glass workspace.", table_cell_style),
        ],
        [
            Paragraph("<b>Task-to-Code Traceability</b>", table_cell_bold),
            Paragraph("Abstract: Tickets contain text descriptions with no physical link to code files.", table_cell_style),
            Paragraph("<b>Immediate:</b> Dynamic glowing Bézier wires link task cards directly to source files.", table_cell_style),
        ],
        [
            Paragraph("<b>Version Control Visibility</b>", table_cell_bold),
            Paragraph("Opaque: Complex Git CLI commands or dense flat lists of commit hashes.", table_cell_style),
            Paragraph("<b>Intuitive:</b> The Control Tree visualizes trunk lines, branch forks, and commit node diffs.", table_cell_style),
        ],
        [
            Paragraph("<b>AI Copilot Integration</b>", table_cell_bold),
            Paragraph("Disconnected: Developers manually copy-paste code into external AI tabs.", table_cell_style),
            Paragraph("<b>Contextual:</b> Embedded dual AI decomposes features and auto-drafts commits on-device.", table_cell_style),
        ],
        [
            Paragraph("<b>Developer Engagement & UX</b>", table_cell_bold),
            Paragraph("Low: Rigid, bureaucratic enterprise interfaces causing visual fatigue.", table_cell_style),
            Paragraph("<b>High:</b> Fluid 3D glassmorphic interactions, velocity tilt, and water-drop release.", table_cell_style),
        ],
    ]
    adv_table = Table(adv_data, colWidths=[42 * mm, 66 * mm, 66 * mm])
    adv_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), c_primary),
        ('GRID', (0, 0), (-1, -1), 0.5, c_border),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [c_white, c_light_slate]),
        ('PADDING', (0, 0), (-1, -1), 4),
    ]))
    story.append(adv_table)
    story.append(Spacer(1, 14))

    # Concluding Sign-off Callout
    conclusion_text = (
        "<b>Architectural Conclusion:</b> The kyraAI platform demonstrates that uniting modern Agile sprint workflows, "
        "spatial code-to-task dependency mapping, visual Git version control topology, and dual on-device/cloud AI models "
        "within a high-performance frosted glassmorphism interface eliminates tool fragmentation, minimizes developer cognitive load, "
        "and establishes a next-generation standard for collaborative software engineering."
    )
    conclusion_data = [[Paragraph(conclusion_text, callout_style)]]
    conclusion_table = Table(conclusion_data, colWidths=[174 * mm])
    conclusion_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), c_ice_bg),
        ('BOX', (0, 0), (-1, -1), 1, c_accent),
        ('PADDING', (0, 0), (-1, -1), 8),
    ]))
    story.append(conclusion_table)

    # Build PDF using NumberedCanvas
    doc.build(story, canvasmaker=NumberedCanvas)
    print(f"PDF Successfully Generated: {filename}")

if __name__ == "__main__":
    out_pdf = "kyraAI_System_Analysis_and_Requirements_Report.pdf"
    if len(sys.argv) > 1:
        out_pdf = sys.argv[1]
    build_pdf(out_pdf)
