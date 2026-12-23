import type { NavView } from '../types';

export type ToolGuideId =
  | 'hub'
  | 'keyword-search'
  | 'notes-editor'
  | 'html-files'
  | 'templates-import'
  | 'cloud-files'
  | 'google-drive'
  | 'encryption-share'
  | 'knowledge-graph'
  | 'split-screen'
  | 'study-flashcards'
  | 'study-readlater'
  | 'board-kanban'
  | 'board-habits'
  | 'board-timeblocks'
  | 'canvas'
  | 'finance-ledger'
  | 'finance-subscriptions'
  | 'finance-budgets'
  | 'vault-bookmarks'
  | 'vault-snippets'
  | 'vault-expenses'
  | 'toolkit-calc'
  | 'toolkit-text'
  | 'toolkit-dev'
  | 'toolkit-clock'
  | 'toolkit-security'
  | 'toolkit-color'
  | 'toolkit-audio'
  | 'toolkit-decision'
  | 'calendar'
  | 'insights'
  | 'appearance-pdf';

export type ToolGuideCategory =
  | 'Core Workspace'
  | 'Storage & Privacy'
  | 'Knowledge & Study'
  | 'Tasks & Canvas'
  | 'Money & Vault'
  | 'Work Toolkit (8 Tools)'
  | 'Calendar, Insights & Style';

export interface ToolGuideEntry {
  id: ToolGuideId;
  category: ToolGuideCategory;
  title: string;
  emoji: string;
  tagline: string;
  whenToUse: string;
  howToSteps: string[];
  example: {
    title: string;
    scenario: string;
    sample: string;
    outcome: string;
  };
  subTools: Array<{ name: string; desc: string }>;
  proTip: string;
  navView?: NavView;
}

export const TOOL_GUIDE_CATEGORIES: ToolGuideCategory[] = [
  'Core Workspace',
  'Storage & Privacy',
  'Knowledge & Study',
  'Tasks & Canvas',
  'Money & Vault',
  'Work Toolkit (8 Tools)',
  'Calendar, Insights & Style',
];

export const TOOL_GUIDES: ToolGuideEntry[] = [
  // ── Core Workspace ──────────────────────────────────────────────────────
  {
    id: 'hub',
    category: 'Core Workspace',
    title: 'Command Hub',
    emoji: '🏠',
    tagline: 'Your daily home dashboard with clock, priorities, habits, focus audio, and quick capture.',
    whenToUse: 'Open this every morning to see what matters today and jot down quick thoughts without creating a full note.',
    howToSteps: [
      'Check the greeting card for today’s date, live clock, and quick note/HTML shortcuts.',
      'Add a priority task directly from the Quick Task box — it syncs straight to your Kanban Task Board.',
      'Check off today’s habits and type or speak ideas into the Quick Capture Scratchpad.',
      'Click "Save Scratchpad to Note" whenever you want to turn messy thoughts into a permanent note.',
    ],
    example: {
      title: 'Morning Kickoff',
      scenario: 'You sit down at 9 AM with three ideas and one urgent call.',
      sample: 'Speak via mic: "Prepare Q1 budget slides and call Ramesh at 2 PM"',
      outcome: 'Your thought auto-saves to cloud scratchpad, urgent task appears on Task Board, and Focus Audio starts playing.',
    },
    subTools: [
      { name: 'Quick Capture Scratchpad', desc: 'Auto-synced plain text box with word count and voice dictation.' },
      { name: 'Voice Mic Control', desc: 'Speaks into text across 16 languages (English India, Hindi, Tamil, etc.).' },
      { name: 'Quick Priority Tasks', desc: 'View top open Kanban tasks and add new ones instantly.' },
      { name: 'Today’s Habits Widget', desc: 'One-click daily habit check-ins showing live completion %.' },
      { name: 'Focus Sound Widget', desc: 'Start ambient rain, coding hum, or zen drone without leaving the hub.' },
      { name: 'Recent Notes & HTML', desc: 'Jump straight back into your latest edited pages or saved web reports.' },
    ],
    proTip: 'Press ⌘K (Ctrl+K) to jump anywhere, or use the top Back/Forward buttons (Alt+←/→ or ⌘[/]) and your browser Back button to move smoothly between pages and notes.',
    navView: 'hub',
  },
  {
    id: 'keyword-search',
    category: 'Core Workspace',
    title: 'Global Keyword Search',
    emoji: '🔎',
    tagline: 'Find every note, journal, HTML file, or checklist where a keyword or phrase is mentioned.',
    whenToUse: 'Use whenever you remember a word, person, client, or number and want to see every place it appears across your entire workspace.',
    howToSteps: [
      'Click "Keyword Search" in the sidebar or press ⌘⇧K (Ctrl+Shift+K) from anywhere.',
      'Type any keyword or phrase — live results list every matching note with exact mention counts.',
      'Use Scope (All / Notes & Journals / HTML Files), Notebook, Tag, and Sort filters to narrow results.',
      'Click any highlighted line or "Open Note" to jump straight in with an in-note highlight banner.',
    ],
    example: {
      title: 'Tracing a Client Across Months',
      scenario: 'You want every meeting note, journal entry, and checklist mentioning "Invoice #402".',
      sample: 'Type: Invoice #402 → Toggle "Include Archived" ON',
      outcome: 'Lists every note and HTML report mentioning Invoice #402 with highlighted line excerpts and a 1-click "Highlight in Preview" view.',
    },
    subTools: [
      { name: 'Scope Pills', desc: 'Filter between All, Notes & Journals only, or saved HTML Files only.' },
      { name: 'Notebook & Tag Filters', desc: 'Narrow results to a single notebook, Unfiled notes, or a specific #tag.' },
      { name: 'Case Sensitive & Whole Word', desc: 'Match exact capitalization (Aa) or complete words only.' },
      { name: 'Include Archived', desc: 'Expand your search to also scan archived notes from the cloud.' },
      { name: 'Expandable Excerpts', desc: 'Preview matching lines inline and expand to inspect every single mention.' },
      { name: 'In-Note Highlight Banner', desc: 'Shows exact match count inside the opened note with 1-click Preview highlighting.' },
    ],
    proTip: 'Press ⌘⇧K anytime to jump straight to Keyword Search — or type in ⌘K and pick "Search across all notes & journals".',
    navView: 'search',
  },
  {
    id: 'notes-editor',
    category: 'Core Workspace',
    title: 'Visual Block & Markdown Editor',
    emoji: '📝',
    tagline: 'Write rich notes using Notion-style visual blocks, raw Markdown, or clean Reading Preview.',
    whenToUse: 'Use for daily journals, meeting minutes, research notes, checklists, code snippets, and embedded photos.',
    howToSteps: [
      'Click "+ New Note" in the sidebar (or pick a template from the dropdown arrow).',
      'In Visual mode, type "/" anywhere on a line or click the bottom block pills (Heading, To-Do, Toggle, Callout, Image, Code).',
      'Click the Mic icon to dictate hands-free, or switch between Visual, Markdown, and Preview modes in the top bar.',
      'Check the green "Saved" pill in the top-left header — edits also flush automatically when you switch tabs.',
    ],
    example: {
      title: 'Meeting Note with Wiki-Link & Task',
      scenario: 'Capturing action items and linking to a project page.',
      sample: '/todo Send invoice by Friday\nLinked project: [[Website Redesign]]\n:::toggle Budget Details\nApproved ₹45,000\n:::',
      outcome: 'Creates an interactive checkbox, clickable backlink inside Knowledge Graph, and collapsible section.',
    },
    subTools: [
      { name: 'Visual Mode', desc: 'Block-by-block editor with drag-and-drop reordering, visual editable tables, + insert menu, and zero raw symbols.' },
      { name: 'Markdown Mode', desc: 'Raw split Markdown text + live preview with formatting toolbar.' },
      { name: 'Preview Mode', desc: 'Clean distraction-free reading layout with clickable checkboxes and wiki-links.' },
      { name: 'Image Block', desc: 'Upload photos directly to Cloudflare R2 or paste any https:// URL and press Enter.' },
      { name: 'Checklist & Backlinks Panel', desc: 'Bottom drawer for standalone tasks and automatic incoming/outgoing [[links]].' },
      { name: 'Daily Journal Auto-Rollover', desc: 'Opening Today creates today’s journal automatically and offers 1-click carryover of unfinished tasks from yesterday.' },
      { name: 'Time Machine (Version History)', desc: 'Auto-saves up to 25 snapshots per note, lets you save named checkpoints, inspect line-by-line diffs, and restore any past version safely.' },
      { name: 'Reminders & Pins', desc: 'Set reminders that can repeat daily, weekly or monthly, pin notes to top, favorite, archive, or duplicate.' },
    ],
    proTip: 'Type [[Note Title]] to link notes together — clicking a missing link creates that note automatically!',
    navView: 'all',
  },
  {
    id: 'html-files',
    category: 'Core Workspace',
    title: 'HTML Files Library',
    emoji: '🌐',
    tagline: 'Save and run complete standalone interactive HTML web pages, dashboards, and AI outputs.',
    whenToUse: 'Perfect for saving HTML reports, interactive charts, stock dashboards, landing pages, or offline articles (up to 2 MB each on free accounts).',
    howToSteps: [
      'Click "Import HTML Files" in the sidebar (supports bulk drag-and-drop).',
      'Choose "Preserve Original HTML" to keep full styling/scripts intact, or convert to an editable Markdown note.',
      'Pick a notebook or tags, then open any saved file inside the dedicated "HTML Files" tab.',
      'Use viewer buttons to open in a new tab, download the .html file, or convert a copy to Markdown.',
    ],
    example: {
      title: 'Saving an Interactive Report',
      scenario: 'You generated a 1.5 MB HTML dashboard with embedded charts.',
      sample: 'Drag report.html → Preserve Original HTML → Save in "HTML Files"',
      outcome: 'File offloads safely to Cloudflare R2 (keeps DB fast), opens interactively inside a sandboxed viewer, and can be shared publicly.',
    },
    subTools: [
      { name: 'Bulk Import Modal', desc: 'Upload multiple .html/.htm files at once with progress tracking.' },
      { name: 'Sandboxed Live Viewer', desc: 'Runs interactive HTML safely without breaking the main app.' },
      { name: 'Convert to Note', desc: 'Extracts headings, lists, and text into a normal editable Markdown note.' },
      { name: 'Open in New Tab / Download', desc: 'View full-screen or save the original .html back to your computer.' },
    ],
    proTip: 'Large HTML files over 100 KB are stored on Cloudflare R2 automatically, so they load smoothly without hitting D1 limits.',
    navView: 'html',
  },
  {
    id: 'templates-import',
    category: 'Core Workspace',
    title: '12 Templates, Backup & Import',
    emoji: '🗂️',
    tagline: 'Start pages faster with 12 ready-made templates and safely back up or restore your whole workspace.',
    whenToUse: 'Use templates whenever starting recurring notes (meetings, study, sprint, budget) and backups for extra peace of mind.',
    howToSteps: [
      'Click the small arrow beside "+ New Note" and pick "Browse All 12 Templates" (or press ⌘K → Browse Template Gallery).',
      'Filter by category (Core, Work, Study, Personal, Finance), preview the layout, and click "Use Template".',
      'For backups, open Settings → Backup, Restore & Import to download a full JSON archive.',
      'You can also bulk-import existing .md or .txt files from Obsidian, Notion, or Apple Notes.',
    ],
    example: {
      title: 'Moving Notes from Obsidian / Folder',
      scenario: 'You have 15 Markdown notes on your laptop.',
      sample: 'Settings → Bulk Import .md / .txt → Select target notebook',
      outcome: 'All 15 files import cleanly into Daily Notes OS without losing formatting or filenames.',
    },
    subTools: [
      { name: 'Template Gallery (12)', desc: 'Meeting Notes, Daily Journal, Project Plan, Cornell Study, Decision Log, and more.' },
      { name: 'Download JSON Backup', desc: 'Exports all notes, uploaded files, folders, tags, checklists, reminders, and OS tools.' },
      { name: 'Restore JSON Backup', desc: 'Non-destructive merge restore with preview counts before importing.' },
      { name: 'Bulk .md / .txt Import', desc: 'Upload multiple text/Markdown files into any chosen notebook.' },
      { name: 'Mobile Share Target & Web Clipper', desc: 'Share links, quotes, images, PDFs, or HTML files directly from your phone or browser bookmarklet into Notes, Today’s Journal, Read-Later, Kanban, or Cloud Files.' },
    ],
    proTip: 'JSON Restore merges safely — it adds missing notes instead of wiping what you already have.',
  },

  // ── Storage & Privacy ───────────────────────────────────────────────────
  {
    id: 'cloud-files',
    category: 'Storage & Privacy',
    title: 'Cloud Files & PDF Vault',
    emoji: '☁️',
    tagline: 'Personal Cloudflare R2 file vault for PDFs, receipts, images, CSVs, and office documents.',
    whenToUse: 'Store reference PDFs, scanned bills, screenshots, spreadsheets, or ZIP archives (up to 2 MB free / 10 MB admin, images auto-compressed to WebP).',
    howToSteps: [
      'Click "Upload File" or drag-and-drop PDFs, images, docs, or spreadsheets into the Vault.',
      'Filter files by category pills (All, Documents, Images, PDFs, Note Media) or search by name.',
      'Click any file to preview it cleanly inside the app (images & PDFs render inline).',
      'Use quick buttons to copy the shareable file URL, rename, download, or insert into a note.',
    ],
    example: {
      title: 'Saving a Warranty Receipt',
      scenario: 'You bought a laptop and want the invoice handy everywhere.',
      sample: 'Upload invoice.pdf → Category: PDFs → Rename: "Laptop Warranty 2026"',
      outcome: 'Stored safely on Cloudflare R2; searchable anytime on phone or laptop.',
    },
    subTools: [
      { name: 'Drag & Drop Uploader', desc: 'Accepts images, PDF, TXT, MD, CSV, JSON, Word, Excel, PowerPoint, and ZIP.' },
      { name: 'XSS-Safe Allowlist', desc: 'Blocks raw HTML/SVG script files from this vault to keep downloads safe.' },
      { name: 'Inline Preview & Copy URL', desc: 'View images/PDFs immediately or copy the direct URL to paste into any note.' },
      { name: 'Note Media Tracking', desc: 'Images uploaded inside notes automatically appear here so you never lose them.' },
    ],
    proTip: 'Free accounts get 15 MB on Cloudflare R2 (admin accounts are unlimited). Need more space? Switch to the "My Google Drive (15 GB Free)" tab right at the top!',
    navView: 'files',
  },
  {
    id: 'google-drive',
    category: 'Storage & Privacy',
    title: 'My Google Drive (15 GB Free)',
    emoji: '🟢',
    tagline: 'Bring your own Google Drive to store files (up to 50 MB each) and workspace backups with zero server quota used.',
    whenToUse: 'Use when you want to upload larger PDFs, videos, ZIPs, images, or automatic JSON snapshots into your own private 15 GB Google Drive.',
    howToSteps: [
      'Open Cloud Files → "My Google Drive (15 GB Free)" tab (or Settings → My Google Drive).',
      'Click "Connect Google Drive" (or add a free Google OAuth Client ID once if prompted).',
      'Upload or drag-and-drop any file up to 50 MB — images are auto-compressed to WebP to save your Drive space.',
      'In Settings, click "Sync Workspace to Drive" anytime to save a latest sync + dated snapshot you can restore on any device.',
    ],
    example: {
      title: 'Offloading Large PDFs & Backups',
      scenario: 'You have 40 MB of scanned tax PDFs and want a weekly workspace backup.',
      sample: 'Connect Google Drive → Upload tax-pdfs/ to "Daily Notes OS/Files" → Click "Sync Workspace to Drive"',
      outcome: 'Files live safely in your own Google Drive using 0 MB of Cloudflare R2 quota.',
    },
    subTools: [
      { name: 'Private drive.file Scope', desc: 'Daily Notes can only view and manage files inside its own "Daily Notes OS" folder.' },
      { name: '50 MB Direct Browser Uploads', desc: 'Uploads straight from your browser to Google Drive with automatic WebP compression.' },
      { name: 'Authenticated Inline Preview', desc: 'Preview private Drive images and PDFs safely inside the app without making them public.' },
      { name: '1-Click Workspace Sync & Restore', desc: 'Save daily-notes-sync-latest.json + dated snapshots and merge-restore anytime.' },
    ],
    proTip: 'You can revoke access anytime from Settings → Disconnect or directly in your Google Account security settings.',
    navView: 'files',
  },
  {
    id: 'encryption-share',
    category: 'Storage & Privacy',
    title: 'AES-256 Lock & Public Share Links',
    emoji: '🔐',
    tagline: 'Keep secrets private with zero-knowledge encryption, or publish any note to a clean read-only web link.',
    whenToUse: 'Use the Lock icon for sensitive diaries/passwords; use the Share icon to send formatted notes or HTML reports to anyone.',
    howToSteps: [
      'Private Lock: Open a note → click the Lock icon in the toolbar → enter a passphrase & optional hint → Lock.',
      'Locked notes auto-relock whenever you switch notes and hide text, checklists, and backlinks until unlocked.',
      'Public Share: Open an unlocked note → click the Share icon → choose expiry (1/7/30 days or never) and optional password.',
      'Copy the /s/... link to share with anyone (no account required for readers). Click Revoke anytime to turn it off.',
    ],
    example: {
      title: 'Sharing a Client Proposal Safely',
      scenario: 'You want a client to read your proposal for 7 days with a passcode.',
      sample: 'Share → Password: "acme2026" → Expires in: 7 days → Copy Link',
      outcome: 'Client sees a crisp read-only page after entering the password, and you can track view count.',
    },
    subTools: [
      { name: 'AES-256-GCM Encryption', desc: 'Encrypts right inside your browser (PBKDF2 150,000 rounds); server never sees your key.' },
      { name: 'Public Share Gate', desc: 'Read-only web page supporting Markdown notes AND interactive HTML reports.' },
      { name: 'Expiry & Regenerate', desc: 'Set auto-expiry dates or rotate the link token to invalidate older URLs.' },
      { name: 'View Counter', desc: 'Shows how many times your shared link has been opened.' },
    ],
    proTip: 'If you forget an AES-256 note passphrase, it CANNOT be recovered — always save a memorable hint!',
  },

  // ── Knowledge & Study ───────────────────────────────────────────────────
  {
    id: 'knowledge-graph',
    category: 'Knowledge & Study',
    title: 'Interactive Knowledge Graph',
    emoji: '🕸️',
    tagline: 'A visual mindmap showing how all your notes, HTML docs, and tags connect via [[wiki-links]].',
    whenToUse: 'Use when exploring big research topics to discover unexpected links between notes or find isolated ("orphan") notes.',
    howToSteps: [
      'Add [[Note Title]] links inside your notes and assign tags or notebooks.',
      'Open Knowledge Graph — linked notes automatically connect with solid lines and tags form diamond hubs.',
      'Scroll to zoom, drag background to pan, drag any dot to rearrange, or hover to spotlight its neighbors.',
      'Click any node to open the Inspector panel, then click "Open Note" or "Open in Split View".',
    ],
    example: {
      title: 'Research Cluster Map',
      scenario: 'Studying AI agents across 6 notes tagged #ai-research.',
      sample: 'In "Agent Overview", write: See [[Memory Systems]] and [[Tool Calling]]',
      outcome: 'All 3 notes link visually with solid indigo lines, and the #ai-research diamond hub connects all 6.',
    },
    subTools: [
      { name: 'Color-Coded Nodes', desc: 'Notebook color = note, Sky-blue = HTML doc, Amber = AES-locked note, Diamond = Tag hub.' },
      { name: 'Show Tags / Hide Orphans', desc: 'Toggle tag hubs or hide unlinked notes to declutter busy graphs.' },
      { name: 'Filter & Search', desc: 'Narrow the graph to a single notebook or search term.' },
      { name: 'Node Inspector Panel', desc: 'Shows snippet, tags, incoming/outgoing links, Open Note, and Open in Split View.' },
    ],
    proTip: 'Bigger circles mean hub notes with lots of connections — great starting points for reviews.',
    navView: 'graph',
  },
  {
    id: 'split-screen',
    category: 'Knowledge & Study',
    title: 'Split-Screen Reference Mode',
    emoji: '🪟',
    tagline: 'Read one note or HTML dashboard side-by-side while writing in another note on desktop.',
    whenToUse: 'Ideal for summarizing a research article, coding next to specs, or taking notes while viewing an HTML report.',
    howToSteps: [
      'On desktop (lg+), open any note and click the Split Screen (two-column) icon next to Focus Mode.',
      'Pick any note or HTML file from the Reference dropdown in the right pane.',
      'Use Swap Panes (⇄) to flip left & right, or click Edit to promote the reference note to main editor.',
      'Click × to close Split Screen and restore your normal note list.',
    ],
    example: {
      title: 'Summarizing an HTML Report',
      scenario: 'You saved a 2 MB quarterly report HTML and want to write bullet takeaways.',
      sample: 'Left pane: "Q4 Summary Notes" | Right pane: quarterly-report.html',
      outcome: 'Write smoothly in Visual mode while interacting with live charts right beside your cursor.',
    },
    subTools: [
      { name: 'Grouped Selector', desc: 'Switches quickly between Notes and HTML Documents.' },
      { name: 'Swap Panes (⇄)', desc: 'Swaps your main editor note with the reference pane note instantly.' },
      { name: 'Live HTML Actions', desc: 'Open HTML in a new tab or download .html right from the split header.' },
      { name: 'Safe Lock Handling', desc: 'AES-locked notes show a lock card instead of ciphertext in reference view.' },
    ],
    proTip: 'You can also launch Split View directly from any node inside the Knowledge Graph Inspector!',
  },
  {
    id: 'study-flashcards',
    category: 'Knowledge & Study',
    title: 'SM-2 Flashcards Study Mode',
    emoji: '🎓',
    tagline: 'Turn your notes into active-recall flashcards scheduled scientifically with SM-2 spaced repetition.',
    whenToUse: 'Use for exams, interviews, programming syntax, languages, or remembering key takeaways from books.',
    howToSteps: [
      'Click the Graduation Cap icon inside ANY note to turn that note’s normal headings, toggles, or bold terms into flashcards.',
      'Or open Read & Study → "Auto-Extract from Notes" to scan all unlocked notes and pick/edit which cards to import.',
      'Click "Start Study Session" to review cards due today.',
      'Press Space (or click the card) to reveal the answer, then rate recall with keys 1 (Again), 2 (Hard), 3 (Good), or 4 (Easy).',
    ],
    example: {
      title: 'Smart Extraction from Normal Notes',
      scenario: 'You write ordinary study notes without special Q:/A: tags.',
      sample: '- **ROCE**: Operating profit divided by capital employed\n:::toggle Why does compounding accelerate?\nBecause future returns earn returns on past returns.\n:::\n## Margin of Safety\nDifference between intrinsic value and market price.',
      outcome: 'One click detects all 3 cards in a preview checklist where you can edit, deselect, pick a deck, and add straight to SM-2.',
    },
    subTools: [
      { name: 'Smart Auto-Extract Preview', desc: 'Detects Toggles, Bold Term bullets, Headings, Q:/A:, and Term :: Definition — with edit & pick checklist.' },
      { name: 'In-Note Flashcard Button', desc: 'Click the Graduation Cap icon in any note toolbar to create cards without leaving your note.' },
      { name: 'SM-2 Scheduler', desc: 'Calculates optimal next review dates (1d → 6d → 14d+); tracks Mastered (7d+) cards.' },
      { name: 'Keyboard Shortcuts & Export', desc: 'Press Space to flip and keys 1–4 to rate fast; export any deck back into a note.' },
    ],
    proTip: 'Your study streak increments once per day when you review at least one card — consistency beats cramming!',
    navView: 'study',
  },
  {
    id: 'study-readlater',
    category: 'Knowledge & Study',
    title: 'Read-Later Queue & Highlights',
    emoji: '📖',
    tagline: 'Save articles, videos, and papers to read later with reading status, quotes, and 1-click note conversion.',
    whenToUse: 'Drop links here instead of leaving 40 browser tabs open. Track what’s unread, reading, or finished.',
    howToSteps: [
      'Paste a URL, optional title, category, read time in minutes, and why you saved it.',
      'Toggle status between Unread, Reading, and Done — star favorites to find gems fast.',
      'Click "Add Highlight" to paste favorite quotes directly onto the saved article card.',
      'Click "Create Literature Note" to turn it into a formatted note, or "Make Flashcard" to study its key idea.',
    ],
    example: {
      title: 'Article → Literature Note → Flashcard',
      scenario: 'You finish reading an article about compounding habits.',
      sample: 'Add highlight: "Tiny 1% daily gains compound dramatically over a year."',
      outcome: 'Mark Done, save as a permanent Literature Note, and push the quote straight into your Flashcards form.',
    },
    subTools: [
      { name: 'Synced with Vault Bookmarks', desc: 'Shares the exact same cloud bookmark list as Vault & Snippets.' },
      { name: 'Status Pills & Filters', desc: 'Filter quickly by Unread, Reading, Done, Favorites, or Category.' },
      { name: 'Inline Highlights', desc: 'Save unlimited quotes under each article with one-click delete.' },
      { name: 'Export Reading List', desc: 'Saves your whole queue with status badges into a single Markdown note.' },
    ],
    proTip: 'Use "Make Flashcard" on your best saved quote to lock the lesson into long-term memory!',
    navView: 'study',
  },

  // ── Tasks & Canvas ──────────────────────────────────────────────────────
  {
    id: 'board-kanban',
    category: 'Tasks & Canvas',
    title: 'Kanban Task Board',
    emoji: '📋',
    tagline: 'Visual 4-column board (Backlog → To Do → In Progress → Done) to organize projects and daily tasks.',
    whenToUse: 'Track work items, personal errands, study chapters, or sprint deliverables with priority badges and due dates.',
    howToSteps: [
      'Type a task title, pick priority (Low/Medium/High/Urgent), optional tag & due date, then click Add.',
      'Move tasks left/right between Backlog, To Do, In Progress, and Done as work progresses.',
      'Filter by priority or tag when your board gets busy.',
      'Click "Save to Note" to generate a clean Markdown progress report of your board.',
    ],
    example: {
      title: 'Weekly Sprint Board',
      scenario: 'Managing a product launch across 4 tasks.',
      sample: 'Task: "Record demo video" · Priority: High · Tag: Launch · Column: In Progress',
      outcome: 'Shows automatically in Command Hub’s top priorities list until you move it to Done.',
    },
    subTools: [
      { name: '4 Workflow Columns', desc: 'Backlog, To Do, In Progress, and Done synced live to the cloud.' },
      { name: 'Priority & Due Dates', desc: 'Urgent/High/Medium/Low color chips help you pick what to do first.' },
      { name: 'Command Hub Sync', desc: 'Top open tasks automatically appear right on your home Command Hub.' },
    ],
    proTip: 'Keep "In Progress" to just 2–3 tasks max so you finish more instead of juggling everything.',
    navView: 'board',
  },
  {
    id: 'board-habits',
    category: 'Tasks & Canvas',
    title: 'Daily Habit Streak Tracker',
    emoji: '🔥',
    tagline: 'Build daily routines with a 7-day interactive grid, emoji labels, colors, and automatic streak counts.',
    whenToUse: 'Track repeating habits like reading, gym, meditation, coding practice, drinking water, or journaling.',
    howToSteps: [
      'Create a habit with an emoji, name, and accent color.',
      'Click any day box in the last-7-days grid to mark it completed (or undo).',
      'Watch your consecutive streak counter (🔥 Xd) climb automatically.',
      'Export a snapshot summary to your notes during weekly or monthly reviews.',
    ],
    example: {
      title: 'Evening Reading Routine',
      scenario: 'Want to read 20 minutes every night.',
      sample: '📚 Read 20 mins → Click today’s square when finished',
      outcome: 'Updates both the Habit grid and Command Hub completion percentage bar instantly.',
    },
    subTools: [
      { name: '7-Day Check Matrix', desc: 'Catch up on yesterday or review your past week at a glance.' },
      { name: 'Automatic Streak Engine', desc: 'Counts consecutive completed days without manual tracking.' },
      { name: 'Emoji & Color Customizer', desc: 'Color-code health, learning, focus, and mindfulness habits.' },
    ],
    proTip: 'Start with 3 small, easy habits — checking them off on Command Hub builds instant momentum!',
    navView: 'board',
  },
  {
    id: 'board-timeblocks',
    category: 'Tasks & Canvas',
    title: 'Daily Time Blocking Schedule',
    emoji: '⏰',
    tagline: 'Plan your day hour-by-hour (06:00–22:00) with color-coded Deep Work, Meeting, Admin, Learning & Break blocks.',
    whenToUse: 'Use when your to-do list feels overwhelming and you need realistic dedicated slots on your calendar.',
    howToSteps: [
      'Pick a date using the previous/next day arrows.',
      'Type what you’ll work on inside any hour row (e.g., 09:00) and pick its category.',
      'Color-coding shows at a glance whether your day has enough Deep Work vs Meetings.',
      'Click "Save Schedule to Note" to archive your day’s plan inside your journal.',
    ],
    example: {
      title: 'Focused Morning Plan',
      scenario: 'Blocking uninterrupted coding time before afternoon calls.',
      sample: '09:00 Deep Work: Build API | 11:00 Break: Walk | 14:00 Meeting: Team Sync',
      outcome: 'Creates a clear, calm daily blueprint synced across your phone and laptop.',
    },
    subTools: [
      { name: '5 Block Categories', desc: 'Deep Work (indigo), Meeting (amber), Admin (slate), Learning (green), Break (rose).' },
      { name: 'Multi-Day Navigation', desc: 'Plan tomorrow tonight or review previous days effortlessly.' },
      { name: 'Cloud Sync', desc: 'Automatically saves every hour block to your account.' },
    ],
    proTip: 'Protect at least one 90-minute Deep Work block before checking messages or email!',
    navView: 'board',
  },
  {
    id: 'canvas',
    category: 'Tasks & Canvas',
    title: 'Canvas Studio (Whiteboard)',
    emoji: '🎨',
    tagline: 'Infinite-style multi-board freehand whiteboard for sketching diagrams, architecture, flowcharts, and sticky ideas.',
    whenToUse: 'Use when thinking visually — wireframes, system architecture, mindmaps, math sketches, or quick drawings.',
    howToSteps: [
      'Create or switch boards from the board selector in the header.',
      'Pick a tool (Select, Freehand Pen, Arrow/Line, Rectangle, Circle, Text, Eraser), color, and stroke size.',
      'Draw on the canvas — undo/redo works anytime, and boards auto-save to the cloud.',
      'Export as PNG or click "Save to Note" to embed your sketch cleanly inside a note!',
    ],
    example: {
      title: 'App Architecture Diagram',
      scenario: 'Mapping how Frontend, Cloudflare Worker, D1, and R2 talk to each other.',
      sample: 'Draw 4 rectangles + arrows + labels → Click "Save to Note"',
      outcome: 'Saves your multi-board sketch in the cloud AND creates an archived HTML sketch note.',
    },
    subTools: [
      { name: 'Multiple Named Boards', desc: 'Keep separate canvases for different projects or brainstorms.' },
      { name: 'Drawing & Shape Tools', desc: 'Pen, shapes, arrows, text labels, color palette, stroke width & eraser.' },
      { name: 'Undo / Redo & Clear', desc: 'Mistake-proof sketching with full history controls.' },
      { name: 'Export & Save to Note', desc: 'Download artwork or archive snapshots straight into your notes.' },
    ],
    proTip: 'Use a dark/light contrasting color so your diagram looks crisp in both Light and Dark mode.',
    navView: 'canvas',
  },

  // ── Money & Vault ───────────────────────────────────────────────────────
  {
    id: 'finance-ledger',
    category: 'Money & Vault',
    title: 'Money Ledger & Analytics',
    emoji: '💰',
    tagline: 'Full personal income & expense tracker with monthly KPI cards, category donut chart, and 6-month trend bars.',
    whenToUse: 'Log daily spending and income to see where your money goes, how much you save, and spot trends monthly.',
    howToSteps: [
      'Pick your currency (₹, $, €, £) and month using the arrows in the header.',
      'Add an Expense or Income entry with amount, category, date, and payment method (UPI, Card, Cash, etc.).',
      'Inspect the SVG Category Donut chart and 6-month Income vs Expense bar chart.',
      'Filter/search the ledger, export to CSV for Excel, or save a monthly summary note.',
    ],
    example: {
      title: 'Logging Daily Expenses',
      scenario: 'Tracking lunch and freelance income in December.',
      sample: 'Expense: ₹350 · Food · UPI | Income: ₹25,000 · Freelance · Net Banking',
      outcome: 'Updates Spent, Income, Net Savings, and Category Breakdown Donut immediately.',
    },
    subTools: [
      { name: '4 Live KPI Cards', desc: 'Total Spent (vs Budget bar), Total Income, Net Savings, and Monthly Subscriptions.' },
      { name: 'Pure SVG Charts', desc: 'Category spending donut + 6-month income/expense comparison trend bars.' },
      { name: 'Search & Category Filters', desc: 'Quickly audit UPI vs Card spends or filter a single category.' },
      { name: 'CSV & Note Export', desc: 'Download spreadsheets for tax/accounting or save a Markdown recap.' },
    ],
    proTip: 'Data shares the same cloud module as Vault’s quick expense log — everything stays in sync!',
    navView: 'finance',
  },
  {
    id: 'finance-subscriptions',
    category: 'Money & Vault',
    title: 'Subscriptions & Bill Alerts',
    emoji: '🔔',
    tagline: 'Track recurring bills (Netflix, domain, gym, SaaS, SIP/EMI) with overdue & 7-day due alerts and 1-click renewal.',
    whenToUse: 'Never miss a bill or forget to cancel an unused subscription again.',
    howToSteps: [
      'Switch to the Subscriptions tab and add each recurring bill with cycle (weekly/monthly/quarterly/yearly) and next due date.',
      'Watch the top amber alert banner for bills due within 7 days or overdue.',
      'When you pay a bill, click "Mark Paid & Log" — it automatically logs the expense in your ledger AND rolls the due date forward!',
      'Pause inactive subscriptions anytime without deleting them.',
    ],
    example: {
      title: 'Monthly Cloud & Streaming Bills',
      scenario: 'Tracking an ₹649 monthly streaming plan renewing on the 20th.',
      sample: 'Name: Streaming · ₹649 · Monthly · Due: 2026-12-20 → Click "Mark Paid & Log"',
      outcome: 'Logs ₹649 into your December Expense Ledger and advances Next Due Date to Jan 20, 2027.',
    },
    subTools: [
      { name: 'Monthly Normalized Total', desc: 'Converts yearly/quarterly/weekly bills into true monthly cost.' },
      { name: '7-Day & Overdue Alerts', desc: 'Highlights upcoming bills prominently at the top of the tab.' },
      { name: '1-Click Mark Paid & Log', desc: 'Creates ledger entry and advances due date in a single click.' },
      { name: 'Pause / Resume', desc: 'Temporarily pause seasonal services without losing history.' },
    ],
    proTip: 'Review active annual subscriptions once per quarter — cancelling just 1–2 forgotten tools saves thousands!',
    navView: 'finance',
  },
  {
    id: 'finance-budgets',
    category: 'Money & Vault',
    title: 'Category Budgets',
    emoji: '📊',
    tagline: 'Set spending caps for each category (Food, Travel, Shopping, Bills, etc.) with live progress bars.',
    whenToUse: 'Use when overall monthly budgets feel too vague and you want clear guardrails on specific habits like dining out.',
    howToSteps: [
      'Set your overall Monthly Budget in the top KPI card.',
      'In the Category Budgets tab, enter a monthly limit next to any category.',
      'Progress bars shift color as spending climbs (green → amber → red when exceeded).',
      'Adjust limits anytime as your goals change — all saved to the cloud automatically.',
    ],
    example: {
      title: 'Capping Dining Out',
      scenario: 'Keeping Food spending under ₹6,000 this month.',
      sample: 'Food budget: ₹6,000 · Spent so far: ₹4,800 → 80% used (amber warning)',
      outcome: 'Shows ₹1,200 remaining so you can pace spending for the rest of the month.',
    },
    subTools: [
      { name: 'Per-Category Caps', desc: 'Customize budgets across all 12 spending categories.' },
      { name: 'Live Warning Bars', desc: 'Instant visual color cue when approaching or exceeding 80% / 100%.' },
      { name: 'Remaining Balance Readout', desc: 'Shows exact amount left (or overspent) per category.' },
    ],
    proTip: 'Check your last month’s Category Donut first to pick realistic starter limits.',
    navView: 'finance',
  },
  {
    id: 'vault-bookmarks',
    category: 'Money & Vault',
    title: 'Vault Bookmarks',
    emoji: '🔖',
    tagline: 'Fast, searchable grid of your favorite tools, dashboards, docs, and work links.',
    whenToUse: 'Keep frequently used web apps and links organized by category across all devices.',
    howToSteps: [
      'Paste any URL, optional title, category, and quick note, then click Save.',
      'Filter by category pills or type inside "Search links...".',
      'Click any card to open it in a new tab, or click "Save to Note" to export your list.',
      'Click "Open Read & Study →" for reading statuses, highlights, and flashcard conversion.',
    ],
    example: {
      title: 'Work Tools Shelf',
      scenario: 'Saving your cloud dashboard, analytics URL, and docs in one clean grid.',
      sample: 'URL: https://dash.cloudflare.com · Category: Tools · Note: "Workers & R2"',
      outcome: 'Syncs with Read-Later Queue inside Read & Study so you maintain just one bookmark list.',
    },
    subTools: [
      { name: 'Category Filters', desc: 'Work, Learning, Tools, Reading, Design, and Finance.' },
      { name: 'Save to Note', desc: 'Generates a formatted Markdown links directory note in one click.' },
      { name: 'Read & Study Sync', desc: 'Shares live data with Read-Later Queue.' },
    ],
    proTip: 'Don’t worry about typing https:// — the form adds it automatically if missing.',
    navView: 'vault',
  },
  {
    id: 'vault-snippets',
    category: 'Money & Vault',
    title: 'Reusable Snippets & AI Prompts',
    emoji: '⚡',
    tagline: 'Save reusable emails, AI prompts, SQL queries, shell commands, and code templates with {{variables}}.',
    whenToUse: 'Anytime you find yourself typing or copy-pasting the same message, prompt, or command repeatedly.',
    howToSteps: [
      'Choose a type (Prompt, Code, Email, SQL, Shell), give it a title, and paste your template.',
      'Wrap fillable spots in double curly braces like {{client_name}} or {{meeting_type}}.',
      'Fill in the auto-generated variable input boxes right on the card.',
      'Click Copy to grab the finished text with all placeholders automatically filled in!',
    ],
    example: {
      title: 'AI Meeting Summary Prompt',
      scenario: 'Summarizing weekly calls consistently in ChatGPT/Gemini.',
      sample: 'Summarize {{meeting_type}} notes for {{audience}} into Decisions & Action Items.',
      outcome: 'Shows two live inputs ("meeting_type" & "audience") and copies the ready-to-paste prompt in 1 click.',
    },
    subTools: [
      { name: '{{variable}} Auto-Forms', desc: 'Detects every {{name}} tag inside your snippet and builds live fill boxes.' },
      { name: '5 Snippet Categories', desc: 'Prompt, Code, Email, SQL, and Shell badges for clean scanning.' },
      { name: '1-Click Copy & Save to Note', desc: 'Copy resolved output straight to clipboard.' },
    ],
    proTip: 'Save your top 5 AI prompts here — it turns a 2-minute prompt rewrite into a 5-second fill-and-copy.',
    navView: 'vault',
  },
  {
    id: 'vault-expenses',
    category: 'Money & Vault',
    title: 'Quick Expense Log (Vault)',
    emoji: '💳',
    tagline: 'Lightweight quick-entry expense table inside Vault — synced directly with the full Money & Bills hub.',
    whenToUse: 'For logging a quick purchase while browsing bookmarks or snippets without switching views.',
    howToSteps: [
      'Enter title, amount, category, and date, then submit.',
      'Check your running monthly total and top category breakdown.',
      'Export CSV or save a summary note right from the card.',
      'Click "Open Money & Bills Hub" for charts, income tracking, subscriptions, and category budgets.',
    ],
    example: {
      title: 'Fast Coffee Receipt',
      scenario: 'Logging a quick expense mid-task.',
      sample: 'Coffee · ₹180 · Food · Today',
      outcome: 'Instantly updates both this quick list and your full Money & Bills analytics.',
    },
    subTools: [
      { name: 'Quick Add Entry', desc: 'Minimal 4-field form for ultra-fast logging.' },
      { name: 'Full Hub Link', desc: 'One click jumps to Money & Bills charts, income, and subscriptions.' },
    ],
    proTip: 'Use Money & Bills in the sidebar whenever you want donut charts, budgets, or subscription alerts.',
    navView: 'vault',
  },

  // ── Work Toolkit (ALL 8 Sub-Tools Individually!) ────────────────────────
  {
    id: 'toolkit-calc',
    category: 'Work Toolkit (8 Tools)',
    title: 'Calc, Unit Converter & Loan EMI',
    emoji: '🧮',
    tagline: '3 everyday calculators in one: expression math calculator, unit converter, and loan EMI planner.',
    whenToUse: 'Quickly evaluate GST/percentages, convert km/mi/kg/lb/°C/°F, or estimate monthly loan EMIs.',
    howToSteps: [
      'Expression Calc: Type a formula like ((1250 * 1.18) - 200) / 2 and press Enter to save to history.',
      'Unit Converter: Pick category (Length, Weight, Temp, Data, Time), value, and From/To units.',
      'Loan EMI Calculator: Enter Principal, Annual Interest %, and Tenure (months) to see EMI, total interest, and total payable.',
      'Click "Save to Note" to keep any calculation snapshot for later.',
    ],
    example: {
      title: 'Adding 18% GST & Splitting Equally',
      scenario: 'Two people splitting a ₹1,250 bill with 18% GST minus ₹200 discount.',
      sample: '((1250 * 1.18) - 200) / 2',
      outcome: 'Calculates exact result instantly (637.5) and keeps a clickable history log.',
    },
    subTools: [
      { name: 'Expression Math Engine', desc: 'Supports parentheses, decimals, +, -, *, /, ^ safely.' },
      { name: 'Unit Converter', desc: 'Converts Length, Weight, Temperature, Digital Storage, and Time units.' },
      { name: 'Loan / EMI Calculator', desc: 'Computes monthly EMI, total interest paid, and total repayment.' },
    ],
    proTip: 'Try testing a shorter tenure in the EMI calculator to see how much total interest you can save!',
    navView: 'toolkit',
  },
  {
    id: 'toolkit-text',
    category: 'Work Toolkit (8 Tools)',
    title: 'Text Lab, Case Converter & Diff',
    emoji: '🔤',
    tagline: 'Compare two texts line-by-line, clean up formatting, convert casing, or run Regex Find & Replace.',
    whenToUse: 'Check edits between two document drafts, remove duplicate lines, convert to Title Case, or strip extra spaces.',
    howToSteps: [
      'Paste Original text in Box A and Updated text in Box B.',
      'Read the live color-coded Diff view below (red = removed, green = added).',
      'Use quick transform buttons (UPPERCASE, lowercase, Title Case, Trim, Sort, Dedupe).',
      'Use Regex Find & Replace for bulk pattern replacements across Box A.',
    ],
    example: {
      title: 'Comparing Two Email Drafts',
      scenario: 'Checking exactly which lines changed between version 1 and version 2.',
      sample: 'Box A: "Meet Tuesday at 3 PM" | Box B: "Meet Wednesday at 4 PM"',
      outcome: 'Highlights removed Tuesday line in red and added Wednesday line in green.',
    },
    subTools: [
      { name: 'Line-by-Line Diff', desc: 'Visualizes added, removed, and unchanged lines side-by-side.' },
      { name: 'Case & Cleanup Buttons', desc: 'Instant formatting helpers plus word/character stats.' },
      { name: 'Regex Find & Replace', desc: 'Bulk replace words, emails, digits, or patterns safely.' },
    ],
    proTip: 'Paste a messy copied list and click Dedupe + Sort to clean it in 1 second!',
    navView: 'toolkit',
  },
  {
    id: 'toolkit-dev',
    category: 'Work Toolkit (8 Tools)',
    title: 'JSON, CSV, Base64 & URL Tools',
    emoji: '💻',
    tagline: 'Essential developer & data Swiss-Army knife: format/validate JSON, convert JSON↔CSV, Base64, and URL encode.',
    whenToUse: 'Debugging API responses, turning JSON arrays into Excel CSVs, or decoding Base64/URL strings.',
    howToSteps: [
      'Paste JSON, CSV, or text into the Input box.',
      'Click an action: Format JSON, Minify, JSON → CSV, CSV → JSON, Base64 Encode/Decode, or URL Encode/Decode.',
      'If syntax is invalid, a clear error message pinpoints the issue.',
      'Copy the formatted Output or click "Save to Note".',
    ],
    example: {
      title: 'Turning Spreadsheet CSV into JSON',
      scenario: 'You copied a 3-row CSV and need JSON for code or testing.',
      sample: 'name,role\nAsha,Lead\nRavi,Dev  →  Click "CSV → JSON"',
      outcome: 'Outputs clean, indented JSON array ready to copy in one click.',
    },
    subTools: [
      { name: 'JSON Pretty / Minify', desc: 'Validates syntax and formats with clean indentation.' },
      { name: 'JSON ↔ CSV Converter', desc: 'Moves data effortlessly between spreadsheets and APIs.' },
      { name: 'Base64 & URL Codec', desc: 'Encodes/decodes tokens, query parameters, and strings locally.' },
    ],
    proTip: 'Everything runs 100% inside your browser — private payloads are never sent to any server.',
    navView: 'toolkit',
  },
  {
    id: 'toolkit-clock',
    category: 'Work Toolkit (8 Tools)',
    title: 'World Clock & Meeting Planner',
    emoji: '🌍',
    tagline: 'Live clocks for 8 global tech hubs plus an interactive UTC slider to find overlapping meeting hours.',
    whenToUse: 'Scheduling calls across India, UK, US, Europe, Singapore, Tokyo, or Sydney without timezone math mistakes.',
    howToSteps: [
      'Glance at live times for IST, London, New York, San Francisco, Berlin, Singapore, Tokyo, and Sydney.',
      'Drag the "Meeting Time Planner (UTC)" hour slider from 00:00 to 23:00.',
      'Check which cities fall inside comfortable business hours (9 AM–6 PM highlighted).',
      'Copy or save the proposed meeting times straight into an invite note.',
    ],
    example: {
      title: 'India + London + New York Sync',
      scenario: 'Finding one fair hour for a 3-timezone call.',
      sample: 'Slide UTC hour to 14:00 UTC',
      outcome: 'Shows IST 7:30 PM, London 2:00 PM, New York 9:00 AM — everyone awake and ready!',
    },
    subTools: [
      { name: '8 Live Global Clocks', desc: 'Auto-handles Daylight Saving Time automatically using browser Intl APIs.' },
      { name: 'Meeting Overlap Slider', desc: 'Test any UTC hour and preview local times for every hub simultaneously.' },
    ],
    proTip: 'UTC 13:00–15:00 is typically the golden overlap window for India, Europe, and US East Coast.',
    navView: 'toolkit',
  },
  {
    id: 'toolkit-security',
    category: 'Work Toolkit (8 Tools)',
    title: 'Passwords, UUID & SHA-256 Hash',
    emoji: '🛡️',
    tagline: 'Cryptographically strong password generator, UUID v4 creator, and client-side SHA-256 hash tool.',
    whenToUse: 'Creating strong unique logins, generating database IDs, or checking text checksums securely offline.',
    howToSteps: [
      'Password Generator: Pick length (8–64), toggle uppercase/numbers/symbols, and click Generate.',
      'UUID Generator: Generate fresh random v4 UUIDs with one-click copy.',
      'SHA-256 Hasher: Type or paste any text to compute its exact 64-character hex hash locally.',
      'Check password strength meter before copying.',
    ],
    example: {
      title: 'Generating a Strong API Secret',
      scenario: 'You need a 24-character random password with symbols.',
      sample: 'Length: 24 · Uppercase + Numbers + Symbols → Generate → Copy',
      outcome: 'Uses browser Web Crypto (crypto.getRandomValues) for true randomness — zero network calls.',
    },
    subTools: [
      { name: 'Crypto Password Builder', desc: 'True CSPRNG randomness with live strength indicator.' },
      { name: 'UUID v4 Generator', desc: 'Instant standard unique identifiers for apps and records.' },
      { name: 'SHA-256 Checksum', desc: 'Computes cryptographic digests locally using Web Crypto.' },
    ],
    proTip: 'Never paste real master passwords into notes unless that note is locked with AES-256!',
    navView: 'toolkit',
  },
  {
    id: 'toolkit-color',
    category: 'Work Toolkit (8 Tools)',
    title: 'Color Converter & WCAG Contrast',
    emoji: '🎨',
    tagline: 'Convert HEX/RGB/HSL colors and verify accessible text contrast ratios (AA / AAA).',
    whenToUse: 'Designing websites, presentations, charts, or UI components where text must stay crisp and readable.',
    howToSteps: [
      'Pick a Foreground (text) color and a Background color.',
      'Inspect live HEX, RGB, and HSL values ready to copy for CSS or Figma.',
      'Read the computed WCAG contrast ratio (e.g., 7.2:1) and AA/AAA pass/fail badges.',
      'Preview real sample text right inside the color card.',
    ],
    example: {
      title: 'Checking Button Readability',
      scenario: 'Testing white text on indigo #4f46e5 background.',
      sample: 'Foreground: #ffffff | Background: #4f46e5',
      outcome: 'Shows contrast ratio ~6.29:1 — passes WCAG AA for normal & large text.',
    },
    subTools: [
      { name: 'HEX / RGB / HSL Formats', desc: 'Click any value to copy directly into CSS or design tools.' },
      { name: 'WCAG AA & AAA Checker', desc: 'Flags low-contrast color combinations before you ship.' },
    ],
    proTip: 'Aim for at least 4.5:1 contrast for regular body text and 3.0:1 for large headings.',
    navView: 'toolkit',
  },
  {
    id: 'toolkit-audio',
    category: 'Work Toolkit (8 Tools)',
    title: 'Focus Audio Soundscape Mixer',
    emoji: '🎧',
    tagline: 'Procedural Web Audio ambient noise generator (Rain, Brown Noise, Cafe Hum, Zen Drone) with zero streaming.',
    whenToUse: 'Block out distractions during deep work, reading, or studying — keeps playing across all tabs!',
    howToSteps: [
      'Pick a preset (Deep Coding, Rainy Cafe, Zen Drone) or drag individual channel volume sliders.',
      'Click Play — audio generates smoothly in real time right inside your browser.',
      'Use the floating bottom Audio Dock to pause, adjust master volume, or mute from any tab.',
    ],
    example: {
      title: 'Deep Writing Setup',
      scenario: 'Drowning out office chatter while drafting a report.',
      sample: 'Rain 45% + Soft Brown Noise 35% → Play → Enter Focus Mode (⌘⇧F)',
      outcome: 'Crisp loop-free soundscape plays continuously with zero MP3 downloads or internet usage.',
    },
    subTools: [
      { name: '4 Layered Channels', desc: 'Mix gentle rain, warm brown noise, cafe buzz, and calm drone freely.' },
      { name: 'Persistent Mini Dock', desc: 'Stays accessible in the corner even while switching notes or tools.' },
      { name: 'Zero Bandwidth', desc: '100% synthesized via Web Audio API — works completely offline.' },
    ],
    proTip: 'Brown noise is lower and softer than white noise — many people find it far easier to focus with.',
    navView: 'toolkit',
  },
  {
    id: 'toolkit-decision',
    category: 'Work Toolkit (8 Tools)',
    title: 'Weighted Decision Matrix',
    emoji: '⚖️',
    tagline: 'Make tough choices objectively by scoring options against weighted criteria.',
    whenToUse: 'Choosing between job offers, laptops, software tools, apartments, investments, or project approaches.',
    howToSteps: [
      'List your Criteria (e.g., Cost, Speed, Quality) and assign importance Weights (1–5).',
      'Add the Options you are comparing (e.g., Option A vs Option B).',
      'Score each option on every criterion from 1 to 5.',
      'Read the automatic weighted winner ranking and click "Save Decision to Note" to document why!',
    ],
    example: {
      title: 'Choosing a Hosting Stack',
      scenario: 'Comparing Cloudflare Workers vs a VPS server.',
      sample: 'Cost (weight 5), Speed (4), Simplicity (3) → Score each 1–5',
      outcome: 'Calculates exact weighted totals and crowns the highest-scoring choice automatically.',
    },
    subTools: [
      { name: 'Custom Criteria & Weights', desc: 'Add/remove any factors and weight what truly matters most (1–5).' },
      { name: 'Automatic Ranking', desc: 'Calculates weighted sums and highlights the winner live.' },
      { name: 'Save Decision Log', desc: 'Archives your scoring table inside a permanent Markdown note.' },
    ],
    proTip: 'If you feel disappointed by the winner, that reveals a hidden factor you should add as a new criterion!',
    navView: 'toolkit',
  },

  // ── Calendar, Insights & Style ──────────────────────────────────────────
  {
    id: 'calendar',
    category: 'Calendar, Insights & Style',
    title: 'Calendar View',
    emoji: '📅',
    tagline: 'Visual monthly calendar showing every note you wrote by date — click any day to open or start a note.',
    whenToUse: 'Reviewing your month at a glance, checking daily journals, or finding notes from a specific week.',
    howToSteps: [
      'Browse months with the previous/next arrows or tap "Today" to jump back.',
      'Dates with notes display dots/chips showing their icons and titles.',
      'Click an existing note chip to open it, or click "+" on any day to create a note dated for that exact day.',
    ],
    example: {
      title: 'Backfilling a Travel Journal',
      scenario: 'Adding notes for last Friday’s trip.',
      sample: 'Click Friday’s cell → "+" → Writes a note automatically stamped with Friday’s date.',
      outcome: 'Keeps your timeline accurate even when you journal a couple of days later.',
    },
    subTools: [
      { name: 'Month Navigation', desc: 'Quick jump to any past or future month plus a Today button.' },
      { name: 'Per-Date Creation', desc: 'Creates notes pre-dated to whichever calendar square you click.' },
    ],
    proTip: 'Your Note Date can be edited anytime inside the editor header strip below the title.',
    navView: 'calendar',
  },
  {
    id: 'insights',
    category: 'Calendar, Insights & Style',
    title: 'Workspace Insights & Streaks',
    emoji: '📈',
    tagline: 'Analytics dashboard with a 1-Click Weekly Review Generator combining Notes, Tasks, Habits, Time Blocks, Money, and Study.',
    whenToUse: 'Run a Sunday review in one click, check writing momentum, see which topics you focus on, and track streaks.',
    howToSteps: [
      'Click "1-Click Save Review Note" on the Weekly Review banner to save your Last 7 Days digest straight into Notes.',
      'Or click "Customize & Preview" to switch periods (Last 7 Days / This Week / Last Week / Last 30 Days) and toggle sections.',
      'Review top KPI cards, click any square in the 12-week heatmap to jump to notes from that day, and toggle "Include Archived".',
      'Check notebook & tag distribution bars to spot where your energy goes.',
    ],
    example: {
      title: 'Monthly Writing Check-in',
      scenario: 'Checking how consistent your journaling was this month.',
      sample: 'Open Insights → See 12-day streak, 18 notes, 4,620 total words',
      outcome: 'Spot gaps, celebrate milestones, and review top tags.',
    },
    subTools: [
      { name: '1-Click Weekly Review Generator', desc: 'Compiles Notes (wiki-linked), completed & open tasks, habits, time blocks, spending, and study reviews into a structured note with reflection prompts.' },
      { name: 'Writing Streak Counter', desc: 'Tracks consecutive active writing days automatically.' },
      { name: 'Notebook & Tag Breakdown', desc: 'Shows counts and share across your knowledge areas.' },
      { name: 'Include Archived Toggle', desc: 'Compare active-only stats vs your lifetime archive.' },
    ],
    proTip: 'Writing even 1 short reflection daily keeps your streak alive and builds a searchable memory bank.',
    navView: 'insights',
  },
  {
    id: 'appearance-pdf',
    category: 'Calendar, Insights & Style',
    title: 'Theme Studio & Vector PDF Export',
    emoji: '✨',
    tagline: 'Customize colors, paper themes, fonts, and line spacing — and export crisp A4 vector PDFs from any note.',
    whenToUse: 'Personalize Daily Notes for comfortable day/night reading, or print/share polished PDF documents.',
    howToSteps: [
      'Click the Palette icon in the sidebar header (or Settings → Customize, or ⌘K → Theme Studio).',
      'Pick Light/Dark mode, 1 of 6 Accent Colors, 1 of 5 Paper Surfaces, Font, Size, Line Spacing, and Page Width.',
      'Watch the Live Preview update immediately; click "Reset to Defaults" anytime.',
      'Inside any note editor, click the Printer icon next to Download (.md) to export a styled vector PDF.',
    ],
    example: {
      title: 'Cozy Late-Night Reading + Clean PDF',
      scenario: 'Reading comfortably at night, then printing a clean report next morning.',
      sample: 'Dark Mode + Warm Sepia + Serif + Relaxed spacing → Print icon → Save as PDF',
      outcome: 'Soft warm screen at night; sharp white A4 vector PDF matching your font & accent color when exported.',
    },
    subTools: [
      { name: '6 Global Accent Colors', desc: 'Indigo, Violet, Ocean Sky, Emerald, Amber, and Rose — recolors the whole app.' },
      { name: '5 Paper Surface Themes', desc: 'Default, Warm Sepia, Midnight Navy, Forest Sage, and Nord Frost (light & dark).' },
      { name: 'Typography Controls', desc: 'Sans/Serif/Mono fonts, Small/Default/Large size, Compact/Relaxed/Airy spacing.' },
      { name: 'Clean Vector PDF Export', desc: 'Popup-free A4 print engine preserving headings, tables, code, tags & checklists.' },
    ],
    proTip: 'Your theme loads before React even boots — zero white flash on page refresh!',
  },
];

export const TOOL_GUIDE_MAP: Record<ToolGuideId, ToolGuideEntry> = TOOL_GUIDES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<ToolGuideId, ToolGuideEntry>
);
