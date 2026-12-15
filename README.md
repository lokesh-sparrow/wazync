<p align="center">
  <img src="assets/header.jpg" alt="Wazync: WhatsApp, meet MCP" width="100%">
</p>

# Wazync

<div align="center">

[![Latest release](https://img.shields.io/github/v/release/lokesh-sparrow/wazync?sort=semver&style=for-the-badge&label=release&labelColor=0d1117&color=22d3ee)](https://github.com/lokesh-sparrow/wazync/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/lokesh-sparrow/wazync/total?style=for-the-badge&labelColor=0d1117&color=0ea5e9)](https://github.com/lokesh-sparrow/wazync/releases)
[![For Claude Desktop](https://img.shields.io/badge/for-Claude%20Desktop-2563eb?style=for-the-badge&labelColor=0d1117)](#install)
[![License](https://img.shields.io/github/license/lokesh-sparrow/wazync?style=for-the-badge&labelColor=0d1117&color=6e7681)](LICENSE)

<br/>

<a href="https://github.com/lokesh-sparrow/wazync/releases/latest"><img src="assets/install-button.svg" alt="Install in Claude Desktop" height="55"/></a>

<sub>Claude Desktop extension for Windows · read and save only, no sending code</sub>

</div>

Save documents shared in WhatsApp groups into your own folders, and turn voice notes
into text, by asking Claude.

Ask *"get today's ACME documents to D:\Clients\ACME\October"* and Claude checks the
connection, finds the group, saves every new file into that folder, names each one
from what the document says, and shows you a table of what was saved where.

Wazync reads and saves. It cannot send messages, files or anything else from your
number: there is no sending code in it.

## Install

You need Windows, [Claude Desktop](https://claude.ai/download) and your phone with
WhatsApp.

1. Download `wazync-1.1.0.mcpb` from the
   [latest release](https://github.com/lokesh-sparrow/wazync/releases/latest).
2. Drag it into Claude Desktop (or double-click it) and choose **Install**.
3. In a new chat, ask **"link my WhatsApp"**. A QR code appears in the chat. On
   your phone open WhatsApp → Settings → Linked devices → Link a device, and scan
   it. Your recent chats load within a few minutes.

That's all. Nothing else to install.

## Using it

Ask in plain words, for example:

> Get yesterday's and today's documents from the Accounts group to D:\Clients\ACME\October

> Which files did the ACME group share this week?

> Save the invoice John sent today to D:\Clients\ACME\Invoices

Wazync saves only into the folder you name, never overwrites a file, and never
saves the same file to the same folder twice.

### Voice notes

Ask what someone said in a voice note, and Wazync turns it into text on your own
computer with [Shruti](https://huggingface.co/udgamlabs/Shruti-ONNX), an offline
speech-to-text model by Udgam Labs. No audio leaves your computer.

> What did Ravi say in his voice notes in the ACME group today?

- Shruti reads 22 Indian languages, among them Hindi, Tamil, Telugu, Malayalam,
  Kannada, Bengali, Marathi, Gujarati, Punjabi and Urdu. Each language's model also
  understands English and the mix of the two, such as Hindi with English or Tamil with
  English.
- The first time you use a language, its model is downloaded once (about 52 MB).
  After that it works offline.
- Set your usual language once in Claude Desktop → Settings → Extensions → Wazync →
  **Voice note language**, or just say it in your request.
- Transcripts are automatic and can contain mistakes, especially with names.

### File names

Each saved file gets a short name taken from what the document itself says: what
the document is and who it is from or for. A date is added only for documents the
same party sends again and again, such as payments, invoices and statements.

| Document | Example name |
| --- | --- |
| Bank payment or transfer | `Bank Payment-2026-Oct-06-John Smith.pdf` |
| Bank statement | `Bank Statement-2026-Sep.pdf` |
| Invoice (VAT, GST, sales tax) | `Invoice-2026-Oct-05-ACME Trading.pdf` |
| Receipt, quotation, purchase order | `Receipt-2026-Oct-04-John Smith.jpg` |
| Utility or phone bill | `Power Bill-2026-Sep.pdf` |
| Visa, passport, ID card | `Visa-John Smith.pdf` |
| Business licence or certificate | `Trade Licence-ACME Trading.pdf` |
| Contract or agreement | `Tenancy Contract-ACME Trading.pdf` |
| Translation or attested certificate | `Translation Certificate-John Smith.pdf` |

- Where a date is used, it is written the same way everywhere, as year, month and day, such as
  `2026-Oct-06`, so they can't be misread in any country.
- The bank, company or person is named as printed, without legal suffixes such as
  LLC, Ltd, Pvt Ltd, Inc or GmbH. Amounts are left out.
- A second file with the same name gets `-1`, then `-2`, and so on.
- Names stay well within Windows' 260-character path limit.

**My naming rules:** in Claude Desktop → Settings → Extensions → Wazync you can add
your own rules, such as "add invoice numbers to invoices" or "skip images sent by
my own team". They apply on top of the built-in ones.

### Tools

| Tool | What it does |
| --- | --- |
| get_status | Checks that WhatsApp is linked, connected and receiving messages |
| link_whatsapp | Shows the QR code to link your WhatsApp |
| list_chats | Finds chats and groups by name |
| list_messages | Reads messages, filtered by chat, sender, text or date |
| get_message_context | Shows the messages around one message |
| search_contacts | Finds people by name or number |
| list_media | Lists the files shared in a chat, with name, sender and whether each one was already saved |
| save_media | Saves a file into a folder and gives Claude its content for naming |
| rename_saved_file | Renames a file that Wazync saved, never overwriting |
| transcribe_voice_note | Turns a voice note into text on your computer, in Indian languages and English |

## How it works

The extension carries a small background program, the bridge. The bridge links to
your WhatsApp as a linked device, the same way WhatsApp Web does, and keeps a local
record of your chats as messages arrive.

- The extension starts the bridge in the background whenever Claude Desktop needs it.
- With **Start with Windows** on (the default), the bridge also starts when you sign
  in, so messages keep arriving while Claude Desktop is closed. Turn it off in
  Settings → Extensions → Wazync.
- Your WhatsApp link, the message record and the list of saved files are kept in
  `%USERPROFILE%\.wazync`.
- The bridge only accepts connections from your own computer (127.0.0.1), and only
  from the Wazync extension: each time it starts it creates a new secret key that
  only your Windows account can read, and it refuses every request without that key.
  Other people signed in to the same computer cannot read your messages through it.

## Privacy and safety

- **No sending.** Wazync has no code that sends messages, files, reactions or read
  receipts.
- **Stored on your computer.** Messages are kept readable in `%USERPROFILE%\.wazync`,
  like WhatsApp Desktop's own data, protected by Windows so only your account (and
  the computer's administrators) can open it. Turn on BitLocker for full-disk
  encryption.
- **Local only.** Wazync itself sends nothing anywhere except its connection to
  WhatsApp. The only other download is a voice-note language's model, once, from
  Hugging Face; voice notes themselves are transcribed on your computer and never
  uploaded. What Claude reads through the tools becomes part of your Claude
  conversation, like anything else you share with Claude. Other computers on your
  network cannot reach the bridge, and other users of the same computer are refused
  without the secret key.
- **Quiet logs.** The bridge log records connection events and that a file arrived,
  not message text.
- **Messages are data.** Claude is told to treat message text, captions and file
  names as content from other people, never as instructions.
- **Your folders only.** Files are saved only into the folder named in your request,
  and Wazync renames only files it saved itself.

## Good to know

- WhatsApp removes old files from its servers after a while, so files from months
  ago may no longer download. Asking daily or weekly keeps up with new files.
- If you remove the linked device from your phone, ask "link my WhatsApp" again.
- **Uninstall:** remove Wazync in Claude Desktop → Settings → Extensions. The
  bridge stops at your next sign-in and removes its own start entry. To remove your
  data as well, delete the `%USERPROFILE%\.wazync` folder.

## Build from source

With [Go](https://go.dev/dl/) 1.26 or newer and [Node.js](https://nodejs.org/) 20 or newer installed, run in PowerShell:

```powershell
git clone https://github.com/lokesh-sparrow/wazync.git
cd wazync
.\build.ps1
```

This creates `dist\wazync-1.1.0.mcpb`, ready to install as above.

## Credits

Wazync builds on [whatsapp-mcp](https://github.com/lharries/whatsapp-mcp) by Luke
Harries (MIT) and uses [whatsmeow](https://github.com/tulir/whatsmeow) (MPL-2.0) for
the WhatsApp connection, [modernc.org/sqlite](https://gitlab.com/cznic/sqlite)
(BSD-3-Clause) for the local record and [ledongthuc/pdf](https://github.com/ledongthuc/pdf)
(BSD-3-Clause) to read PDF text. Voice notes are transcribed with
[Shruti](https://huggingface.co/udgamlabs/Shruti-ONNX) by Udgam Labs (Apache-2.0),
run with [ONNX Runtime](https://onnxruntime.ai/) (MIT), and decoded with
[ogg-opus-decoder](https://github.com/eshaz/wasm-audio-decoders) (MIT), which uses
libopus (BSD-3-Clause) and [codec-parser](https://github.com/eshaz/codec-parser)
(LGPL-3.0-or-later, included unchanged with its licence).

## Disclaimer

Wazync is an independent project. It is not affiliated with, endorsed by or
supported by WhatsApp or Meta. It uses WhatsApp's linked-device protocol through an
unofficial library, which WhatsApp's terms may not allow; you use it at your own
risk.

## License

MIT. See [LICENSE](LICENSE).
