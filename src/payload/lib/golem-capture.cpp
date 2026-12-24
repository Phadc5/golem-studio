// Golem Studio - ajudante nativo de captura (Windows), criado por Pedrao_PH.
// Por que existe: o script PowerShell de listagem era bloqueado pelo
// antivirus (AMSI) no PC do usuario, e o som do PC dependia de "Mixagem
// estereo" manual. Este programinha resolve os dois sem script:
//   golem-capture.exe list        -> JSON: monitores + janelas + miniatura
//   golem-capture.exe audio-info  -> JSON: formato do som do PC (WASAPI)
//   golem-capture.exe audio       -> som do PC (loopback WASAPI) em PCM
//                                    s16le estereo no stdout, para o ffmpeg
//   golem-capture.exe video-window <hwnd> <fps> <mouse 0/1> [altura-max]
//   golem-capture.exe video-monitor <x> <y> <w> <h> <fps> <mouse 0/1> [altura-max]
//   (altura-max: reduz JA no ajudante para a qualidade escolhida; quadro
//   cru 1080p60 no pipe sao ~500MB/s e travava a previa - v0.10.7)
//                                 -> quadros BGRA crus da JANELA no stdout
//                                    (PrintWindow: o mesmo caminho da
//                                    miniatura, que funciona; o gdigrab
//                                    title= do ffmpeg devolve PRETO em
//                                    janela GPU/Electron como Discord)
//   golem-capture.exe video-monitor <x> <y> <w> <h> <fps> <mouse 0/1>
//                                 -> quadros BGRA crus do monitor no stdout
// A primeira linha do stderr diz o tamanho: "video <largura> <altura>".
// Janela fechada: sai com codigo 3. Minimizada: repete o ultimo quadro.
// So le a tela/janelas e o som de saida; nao clica, nao fecha nada, nao
// guarda nada. Codigo-fonte vai junto no pacote, para conferir.
#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include <windows.h>
#include <dwmapi.h>
#include <gdiplus.h>
#include <mmdeviceapi.h>
#include <audioclient.h>
#include <functiondiscoverykeys_devpkey.h>
#include <io.h>
#include <fcntl.h>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <string>
#include <vector>
#include <algorithm>
#include <mmsystem.h>

using namespace Gdiplus;

static std::string jsonEsc(const std::wstring& w) {
  std::string out;
  int n = WideCharToMultiByte(CP_UTF8, 0, w.c_str(), (int)w.size(), nullptr, 0, nullptr, nullptr);
  std::string u8(n, 0);
  if (n) WideCharToMultiByte(CP_UTF8, 0, w.c_str(), (int)w.size(), &u8[0], n, nullptr, nullptr);
  for (unsigned char c : u8) {
    if (c == '"') out += "\\\"";
    else if (c == '\\') out += "\\\\";
    else if (c < 0x20) { char b[8]; snprintf(b, sizeof b, "\\u%04x", c); out += b; }
    else out += (char)c;
  }
  return out;
}

static std::string b64(const BYTE* p, size_t n) {
  static const char* T = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  std::string o; o.reserve((n + 2) / 3 * 4);
  for (size_t i = 0; i < n; i += 3) {
    int rem = (int)std::min<size_t>(3, n - i);
    unsigned v = p[i] << 16 | (rem > 1 ? p[i + 1] << 8 : 0) | (rem > 2 ? p[i + 2] : 0);
    o += T[(v >> 18) & 63]; o += T[(v >> 12) & 63];
    o += rem > 1 ? T[(v >> 6) & 63] : '=';
    o += rem > 2 ? T[v & 63] : '=';
  }
  return o;
}

// JPEG (largura 400) a partir de um bitmap ja capturado.
static std::string jpegFromBitmap(HBITMAP bmp, int w, int h) {
  Bitmap full(bmp, nullptr);
  int tw = 400, th = std::max(1, h * tw / w);
  Bitmap small(tw, th, PixelFormat24bppRGB);
  {
    Graphics g(&small);
    g.SetInterpolationMode(InterpolationModeHighQualityBicubic);
    g.DrawImage(&full, 0, 0, tw, th);
  }
  CLSID clsid{};
  UINT num = 0, size = 0;
  GetImageEncodersSize(&num, &size);
  std::vector<BYTE> buf(size);
  auto* info = (ImageCodecInfo*)buf.data();
  GetImageEncoders(num, size, info);
  bool found = false;
  for (UINT i = 0; i < num; i++)
    if (!wcscmp(info[i].MimeType, L"image/jpeg")) { clsid = info[i].Clsid; found = true; }
  if (!found) return "";
  IStream* stream = nullptr;
  if (FAILED(CreateStreamOnHGlobal(nullptr, TRUE, &stream))) return "";
  EncoderParameters par{}; par.Count = 1;
  par.Parameter[0].Guid = EncoderQuality;
  par.Parameter[0].Type = EncoderParameterValueTypeLong;
  par.Parameter[0].NumberOfValues = 1;
  ULONG quality = 65;
  par.Parameter[0].Value = &quality;
  std::string out;
  if (small.Save(stream, &clsid, &par) == Ok) {
    HGLOBAL hg = nullptr;
    if (SUCCEEDED(GetHGlobalFromStream(stream, &hg))) {
      SIZE_T n = GlobalSize(hg);
      BYTE* p = (BYTE*)GlobalLock(hg);
      if (p && n) out = "data:image/jpeg;base64," + b64(p, n);
      if (p) GlobalUnlock(hg);
    }
  }
  stream->Release();
  return out;
}

// Miniatura da regiao da TELA (monitor): copia o que esta no monitor.
static std::string thumbJpeg(int x, int y, int w, int h) {
  if (w < 8 || h < 8) return "";
  HDC screen = GetDC(nullptr);
  HDC mem = CreateCompatibleDC(screen);
  HBITMAP bmp = CreateCompatibleBitmap(screen, w, h);
  HGDIOBJ old = SelectObject(mem, bmp);
  BitBlt(mem, 0, 0, w, h, screen, x, y, SRCCOPY | CAPTUREBLT);
  SelectObject(mem, old);
  DeleteDC(mem); ReleaseDC(nullptr, screen);
  std::string out = jpegFromBitmap(bmp, w, h);
  DeleteObject(bmp);
  return out;
}

#ifndef PW_RENDERFULLCONTENT
#define PW_RENDERFULLCONTENT 0x00000002
#endif
// Miniatura da JANELA de verdade (PrintWindow): mostra o conteudo dela
// mesmo com o Golem Studio na frente. Antes era copia da regiao da tela,
// entao TODAS as miniaturas mostravam o Studio (que estava por cima).
// Se a janela nao deixar fotografar (preto), devolve vazio = "sem previa",
// nunca a imagem errada de outra janela.
static std::string thumbWindow(HWND hwnd, int w, int h) {
  if (!hwnd || w < 8 || h < 8) return "";
  HDC screen = GetDC(nullptr);
  HDC mem = CreateCompatibleDC(screen);
  HBITMAP bmp = CreateCompatibleBitmap(screen, w, h);
  HGDIOBJ old = SelectObject(mem, bmp);
  BOOL ok = PrintWindow(hwnd, mem, PW_RENDERFULLCONTENT);
  if (!ok) ok = PrintWindow(hwnd, mem, 0);
  // Quase tudo preto = a janela nao entregou imagem (GPU/protegida).
  bool black = true;
  if (ok) {
    for (int yy = h / 4; yy < h && black; yy += std::max(1, h / 8))
      for (int xx = w / 4; xx < w; xx += std::max(1, w / 8)) {
        COLORREF c = GetPixel(mem, xx, yy);
        if (c != CLR_INVALID && (GetRValue(c) > 12 || GetGValue(c) > 12 || GetBValue(c) > 12)) { black = false; break; }
      }
  }
  SelectObject(mem, old);
  DeleteDC(mem); ReleaseDC(nullptr, screen);
  std::string out = (ok && !black) ? jpegFromBitmap(bmp, w, h) : "";
  DeleteObject(bmp);
  return out;
}


// Icone do programa (para janela minimizada/sem miniatura nao sumir da
// lista: mostra icone + nome, nunca um cartao vazio silencioso).
static std::string iconJpeg(HWND hwnd) {
  HICON icon = (HICON)SendMessageW(hwnd, WM_GETICON, ICON_BIG, 0);
  if (!icon) icon = (HICON)GetClassLongPtrW(hwnd, GCLP_HICON);
  if (!icon) icon = (HICON)SendMessageW(hwnd, WM_GETICON, ICON_SMALL, 0);
  if (!icon) icon = (HICON)GetClassLongPtrW(hwnd, GCLP_HICONSM);
  if (!icon) return "";
  const int S = 96;
  HDC screen = GetDC(nullptr);
  HDC mem = CreateCompatibleDC(screen);
  HBITMAP bmp = CreateCompatibleBitmap(screen, S, S);
  HGDIOBJ old = SelectObject(mem, bmp);
  HBRUSH bg = CreateSolidBrush(RGB(24, 18, 32));
  RECT rc{0, 0, S, S}; FillRect(mem, &rc, bg); DeleteObject(bg);
  DrawIconEx(mem, 16, 16, icon, 64, 64, 0, nullptr, DI_NORMAL);
  SelectObject(mem, old);
  DeleteDC(mem); ReleaseDC(nullptr, screen);
  std::string out = jpegFromBitmap(bmp, S, S);
  DeleteObject(bmp);
  return out;
}

struct Item {
  std::wstring name, title;
  int x, y, w, h;
  bool primary = false;
  bool minimized = false;
  bool cloaked = false;
  HWND hwnd = nullptr;
};
static std::vector<Item> g_monitors, g_windows;

static BOOL CALLBACK monCb(HMONITOR, HDC, LPRECT r, LPARAM) {
  MONITORINFO mi{}; mi.cbSize = sizeof mi;
  // r ja vem com a area do monitor
  Item it;
  it.x = r->left; it.y = r->top; it.w = r->right - r->left; it.h = r->bottom - r->top;
  it.primary = (r->left == 0 && r->top == 0);
  g_monitors.push_back(it);
  return TRUE;
}
static BOOL CALLBACK winCb(HWND hwnd, LPARAM) {
  // v0.10.13: janela MINIMIZADA e janela "cloaked" (outra area de
  // trabalho / app da Loja suspenso) ENTRAM na lista, marcadas. Antes
  // elas eram descartadas em silencio: no PC do usuario so apareciam
  // Golem + Edge, e Discord/Steam/Loja/Configuracoes sumiam sem aviso.
  if (!IsWindowVisible(hwnd)) return TRUE;
  bool minimized = IsIconic(hwnd) != FALSE;
  int len = GetWindowTextLengthW(hwnd);
  if (len < 1) return TRUE;
  std::wstring title(len + 1, 0);
  GetWindowTextW(hwnd, &title[0], len + 1);
  title.resize(wcslen(title.c_str()));
  while (!title.empty() && (title.back() == L' ' || title.back() == L'\t')) title.pop_back();
  if (title.empty() || title == L"Program Manager") return TRUE;
  LONG ex = GetWindowLongW(hwnd, GWL_EXSTYLE);
  if ((ex & WS_EX_TOOLWINDOW) && !(ex & WS_EX_APPWINDOW)) return TRUE;
  int cloaked = 0;
  bool isCloaked = SUCCEEDED(DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED, &cloaked, sizeof cloaked)) && cloaked;
  RECT r{};
  if (minimized) {
    // Minimizada: GetWindowRect devolve posicao fantasma (-32000);
    // o tamanho real esta na posicao normal guardada pelo Windows.
    WINDOWPLACEMENT wp{}; wp.length = sizeof wp;
    if (!GetWindowPlacement(hwnd, &wp)) return TRUE;
    r = wp.rcNormalPosition;
  } else if (!GetWindowRect(hwnd, &r)) return TRUE;
  int w = r.right - r.left, h = r.bottom - r.top;
  if (w < 100 || h < 50) return TRUE;
  for (auto& e : g_windows) if (e.hwnd == hwnd) return TRUE;
  Item it; it.name = title; it.title = title; it.hwnd = hwnd;
  it.x = r.left; it.y = r.top; it.w = w; it.h = h;
  it.minimized = minimized; it.cloaked = isCloaked;
  g_windows.push_back(it);
  return TRUE;
}

static int cmdList() {
  // Coordenadas fisicas reais (sem escala de DPI enganando a captura).
  HMODULE user32 = GetModuleHandleW(L"user32.dll");
  auto setCtx = (BOOL(WINAPI*)(DPI_AWARENESS_CONTEXT))GetProcAddress(user32, "SetProcessDpiAwarenessContext");
  if (setCtx) setCtx(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
  GdiplusStartupInput gsi; ULONG_PTR token = 0;
  GdiplusStartup(&token, &gsi, nullptr);
  EnumDisplayMonitors(nullptr, nullptr, monCb, 0);
  std::sort(g_monitors.begin(), g_monitors.end(),
            [](const Item& a, const Item& b) { return a.primary > b.primary; });
  EnumWindows(winCb, 0);
  // Na frente as que estao na tela; minimizadas/outra area depois.
  std::stable_sort(g_windows.begin(), g_windows.end(),
    [](const Item& a, const Item& b) {
      int sa = (a.minimized ? 1 : 0) + (a.cloaked ? 2 : 0);
      int sb = (b.minimized ? 1 : 0) + (b.cloaked ? 2 : 0);
      return sa < sb;
    });
  if (g_windows.size() > 40) g_windows.resize(40);

  std::string j = "{\"monitors\":[";
  for (size_t i = 0; i < g_monitors.size(); i++) {
    auto& m = g_monitors[i];
    char head[512];
    snprintf(head, sizeof head,
      "%s{\"id\":\"monitor-%zu\",\"kind\":\"monitor\",\"index\":%zu,\"name\":\"%s\","
      "\"sub\":\"%s\",\"x\":%d,\"y\":%d,\"w\":%d,\"h\":%d,\"primary\":%s,\"thumb\":",
      i ? "," : "", i, i, i == 0 ? "Tela inteira" : ("Monitor " + std::to_string(i + 1)).c_str(),
      m.primary ? "Monitor principal - mostra tudo, inclusive o jogo" : "Outra tela ligada neste PC",
      m.x, m.y, m.w, m.h, m.primary ? "true" : "false");
    j += head;
    std::string t = thumbJpeg(m.x, m.y, m.w, m.h);
    j += t.empty() ? "null" : "\"" + t + "\"";
    j += "}";
  }
  j += "],\"windows\":[";
  for (size_t i = 0; i < g_windows.size(); i++) {
    auto& w = g_windows[i];
    char head[256];
    snprintf(head, sizeof head, "%s{\"id\":\"window-%zu\",\"kind\":\"window\",\"index\":%zu,\"name\":\"",
             i ? "," : "", i, i);
    j += head; j += jsonEsc(w.name);
    j += "\",\"title\":\""; j += jsonEsc(w.title);
    const char* sub = w.minimized
      ? "Minimizada - ao compartilhar, ela abre de novo"
      : (w.cloaked ? "Em outra area de trabalho - ao compartilhar, ela vem para ca"
                   : "So esta janela, sem o resto do PC");
    char tail[512];
    snprintf(tail, sizeof tail,
      "\",\"sub\":\"%s\",\"x\":%d,\"y\":%d,\"w\":%d,\"h\":%d,\"hwnd\":\"%llu\","
      "\"minimized\":%s,\"cloaked\":%s,\"thumb\":",
      sub, w.x, w.y, w.w, w.h, (unsigned long long)(uintptr_t)w.hwnd,
      w.minimized ? "true" : "false", w.cloaked ? "true" : "false");
    j += tail;
    std::string t = (w.minimized || w.cloaked) ? "" : thumbWindow(w.hwnd, w.w, w.h);
    j += t.empty() ? "null" : "\"" + t + "\"";
    j += ",\"icon\":";
    std::string ic = t.empty() ? iconJpeg(w.hwnd) : "";
    j += ic.empty() ? "null" : "\"" + ic + "\"";
    j += "}";
  }
  j += "],\"diag\":[\"ajudante nativo golem-capture\"]}";
  fwrite(j.data(), 1, j.size(), stdout);
  fflush(stdout);
  GdiplusShutdown(token);
  return 0;
}

// ---------- som do PC: WASAPI loopback (sem Mixagem estereo manual) ----------
struct AudioDev {
  IMMDevice* dev = nullptr;
  IAudioClient* client = nullptr;
  IAudioCaptureClient* capture = nullptr;
  WAVEFORMATEX* fmt = nullptr;
  bool isFloat = false;
};
static bool openLoopback(AudioDev& a, std::string& err) {
  HRESULT hr = CoInitializeEx(nullptr, COINIT_MULTITHREADED);
  if (FAILED(hr) && hr != RPC_E_CHANGED_MODE) { err = "COM"; return false; }
  IMMDeviceEnumerator* en = nullptr;
  hr = CoCreateInstance(__uuidof(MMDeviceEnumerator), nullptr, CLSCTX_ALL,
                        __uuidof(IMMDeviceEnumerator), (void**)&en);
  if (FAILED(hr)) { err = "enumerador de audio"; return false; }
  hr = en->GetDefaultAudioEndpoint(eRender, eConsole, &a.dev);
  en->Release();
  if (FAILED(hr) || !a.dev) { err = "nenhuma saida de som padrao"; return false; }
  hr = a.dev->Activate(__uuidof(IAudioClient), CLSCTX_ALL, nullptr, (void**)&a.client);
  if (FAILED(hr)) { err = "ativar cliente de audio"; return false; }
  hr = a.client->GetMixFormat(&a.fmt);
  if (FAILED(hr) || !a.fmt) { err = "formato de mixagem"; return false; }
  a.isFloat = a.fmt->wFormatTag == WAVE_FORMAT_IEEE_FLOAT ||
    (a.fmt->wFormatTag == WAVE_FORMAT_EXTENSIBLE && a.fmt->cbSize >= 22 &&
     ((WAVEFORMATEXTENSIBLE*)a.fmt)->SubFormat == KSDATAFORMAT_SUBTYPE_IEEE_FLOAT);
  return true;
}
static int cmdAudioInfo() {
  AudioDev a; std::string err;
  if (!openLoopback(a, err)) {
    printf("{\"ok\":false,\"error\":\"%s\"}", err.c_str());
    return 1;
  }
  // Teste de verdade: inicializa o loopback (so ler o formato nao prova
  // que a captura abre; sem isso o som "disponivel" morria ao compartilhar).
  REFERENCE_TIME period = 0;
  a.client->GetDevicePeriod(nullptr, &period);
  HRESULT hr = a.client->Initialize(AUDCLNT_SHAREMODE_SHARED,
      AUDCLNT_STREAMFLAGS_LOOPBACK, period, 0, a.fmt, nullptr);
  if (FAILED(hr)) {
    printf("{\"ok\":false,\"error\":\"loopback nao inicializou (%08lx)\"}", hr);
    return 1;
  }
  printf("{\"ok\":true,\"rate\":%lu,\"channels\":%u,\"device\":\"Som do PC (WASAPI)\"}",
         a.fmt->nSamplesPerSec, a.fmt->nChannels);
  return 0;
}
static int cmdAudio() {
  AudioDev a; std::string err;
  if (!openLoopback(a, err)) { fprintf(stderr, "audio: %s\n", err.c_str()); return 1; }
  // Periodo padrao do motor de audio, modo compartilhado + loopback.
  REFERENCE_TIME period = 0;
  a.client->GetDevicePeriod(nullptr, &period);
  HRESULT hr = a.client->Initialize(AUDCLNT_SHAREMODE_SHARED,
      AUDCLNT_STREAMFLAGS_LOOPBACK, period, 0, a.fmt, nullptr);
  if (FAILED(hr)) { fprintf(stderr, "audio: Initialize %08lx\n", hr); return 1; }
  hr = a.client->GetService(__uuidof(IAudioCaptureClient), (void**)&a.capture);
  if (FAILED(hr)) { fprintf(stderr, "audio: capture service\n"); return 1; }
  _setmode(_fileno(stdout), _O_BINARY);
  if (FAILED(a.client->Start())) { fprintf(stderr, "audio: Start\n"); return 1; }
  const int rate = (int)a.fmt->nSamplesPerSec;
  const int ch = a.fmt->nChannels;
  const int bytesPer = a.fmt->wBitsPerSample / 8;
  std::vector<int16_t> out;
  out.reserve(rate / 5);
  ULONGLONG start = GetTickCount64();
  long long writtenFrames = 0; // quadros estereo ja mandados
  for (;;) {
    UINT32 packet = 0;
    bool any = false;
    while (SUCCEEDED(a.capture->GetNextPacketSize(&packet)) && packet > 0) {
      BYTE* data = nullptr; UINT32 frames = 0; DWORD flags = 0;
      if (FAILED(a.capture->GetBuffer(&data, &frames, &flags, nullptr, nullptr))) break;
      any = true;
      out.clear();
      for (UINT32 i = 0; i < frames; i++) {
        float L = 0, R = 0;
        if (!(flags & AUDCLNT_BUFFERFLAGS_SILENT) && data) {
          for (int c = 0; c < ch; c++) {
            const BYTE* p = data + ((size_t)i * ch + c) * bytesPer;
            float v = 0;
            if (a.isFloat && bytesPer == 4) memcpy(&v, p, 4);
            else if (bytesPer == 2) { int16_t s; memcpy(&s, p, 2); v = s / 32768.0f; }
            else if (bytesPer == 4) { int32_t s; memcpy(&s, p, 4); v = s / 2147483648.0f; }
            else if (bytesPer == 3) { int32_t s = (p[0] | p[1] << 8 | p[2] << 16); if (s & 0x800000) s |= ~0xFFFFFF; v = s / 8388608.0f; }
            if (c == 0) L = v;
            if (c == 1) R = v;
            if (ch == 1) R = v;
            if (c >= 2) { L += v * 0.5f; R += v * 0.5f; } // centro/surround somam suave
          }
        }
        auto clip = [](float v) -> int16_t {
          v = std::max(-1.0f, std::min(1.0f, v));
          return (int16_t)(v * 32767.0f);
        };
        out.push_back(clip(L)); out.push_back(clip(R));
      }
      a.capture->ReleaseBuffer(frames);
      if (!out.empty()) {
        if (fwrite(out.data(), 2, out.size(), stdout) != out.size()) return 0; // ffmpeg fechou
        fflush(stdout);
        writtenFrames += frames;
      }
    }
    // Loopback fica mudo quando nada toca: completa com silencio no ritmo
    // do relogio, senao o ffmpeg trava esperando audio.
    long long expected = (long long)(GetTickCount64() - start) * rate / 1000;
    if (expected - writtenFrames > rate / 10) { // atrasou mais de 100ms
      long long fill = expected - writtenFrames;
      std::vector<int16_t> zeros((size_t)std::min<long long>(fill, rate) * 2, 0);
      if (fwrite(zeros.data(), 2, zeros.size(), stdout) != zeros.size()) return 0;
      fflush(stdout);
      writtenFrames += (long long)zeros.size() / 2;
    }
    if (!any) Sleep(10);
  }
}

// ---------- video cru (BGRA) para o ffmpeg ----------
// Por que nao gdigrab: janela GPU/Electron (Discord, Muse, Edge com
// aceleracao, jogo) volta PRETA no BitBlt do gdigrab title=, mesmo com a
// miniatura perfeita — foi o defeito da v0.10.4 no PC do usuario (video
// fluindo, 358KB em 10s = quadro preto comprimido). PrintWindow com
// PW_RENDERFULLCONTENT pede o conteudo a propria janela e funciona.
// Monitor: BitBlt da regiao (desktop composto), com CAPTUREBLT.
// Saida: quadros BGRA de tamanho FIXO (par), no ritmo do fps pedido;
// janela que muda de tamanho e esticada para o tamanho inicial (o
// ffmpeg ja escala para a qualidade escolhida). Se o pipe fechar
// (ffmpeg parou), sai limpo. Quadro todo preto e registrado no stderr
// uma vez, para o log dizer a verdade em vez de "compartilhando" mudo.
struct VideoCap {
  int outW = 0, outH = 0;
  HDC screen = nullptr;
  // Dois DIB sections alternando (v0.10.7): desenha num, escreve dele
  // direto (sem GetDIBits convertendo e sem copiar o quadro anterior a
  // cada frame — eram copias de ~8MB a 60fps). O outro guarda o ultimo
  // quadro bom para janela minimizada/falha, sem copia nenhuma.
  HDC mem[2] = {nullptr, nullptr};
  HBITMAP bmp[2] = {nullptr, nullptr};
  HGDIOBJ oldBmp[2] = {nullptr, nullptr};
  BYTE* bits[2] = {nullptr, nullptr};
  int cur = 0;          // onde desenha o proximo quadro
  int lastGood = -1;    // indice do ultimo quadro bom (-1 = nenhum)
  HDC srcMem = nullptr;
  HBITMAP srcBmp = nullptr;
  HGDIOBJ oldSrc = nullptr;
  int srcW = 0, srcH = 0;
  size_t frameBytes() const { return (size_t)outW * outH * 4; }
  bool init(int w, int h) {
    outW = std::max(2, w & ~1); outH = std::max(2, h & ~1);
    screen = GetDC(nullptr);
    srcMem = CreateCompatibleDC(screen);
    BITMAPINFO bi{};
    bi.bmiHeader.biSize = sizeof(BITMAPINFOHEADER);
    bi.bmiHeader.biWidth = outW;
    bi.bmiHeader.biHeight = -outH; // top-down BGRA
    bi.bmiHeader.biPlanes = 1;
    bi.bmiHeader.biBitCount = 32;
    bi.bmiHeader.biCompression = BI_RGB;
    for (int i = 0; i < 2; i++) {
      mem[i] = CreateCompatibleDC(screen);
      bmp[i] = CreateDIBSection(screen, &bi, DIB_RGB_COLORS, (void**)&bits[i], nullptr, 0);
      if (!mem[i] || !bmp[i] || !bits[i]) return false;
      oldBmp[i] = SelectObject(mem[i], bmp[i]);
      SetStretchBltMode(mem[i], COLORONCOLOR); // HALFTONE era lento demais
      memset(bits[i], 0, frameBytes());
    }
    return screen && srcMem;
  }
  HDC dc() { return mem[cur]; }
  BYTE* frame() { return bits[cur]; }
  bool ensureSrc(int w, int h) {
    if (srcBmp && srcW == w && srcH == h) return true;
    if (srcBmp) { SelectObject(srcMem, oldSrc); DeleteObject(srcBmp); srcBmp = nullptr; }
    srcBmp = CreateCompatibleBitmap(screen, w, h);
    if (!srcBmp) return false;
    oldSrc = SelectObject(srcMem, srcBmp);
    srcW = w; srcH = h;
    return true;
  }
  bool mostlyBlack() {
    const BYTE* f = bits[cur];
    long long sum = 0; int n = 0;
    for (size_t i = 0; i + 2 < frameBytes(); i += 4 * 997) {
      sum += f[i] + f[i + 1] + f[i + 2]; n++;
    }
    return n && (sum / n) < 6;
  }
  void drawCursor(int originX, int originY, double scaleX, double scaleY) {
    CURSORINFO ci{}; ci.cbSize = sizeof ci;
    if (!GetCursorInfo(&ci) || !(ci.flags & CURSOR_SHOWING) || !ci.hCursor) return;
    ICONINFO ii{};
    int hx = 0, hy = 0;
    if (GetIconInfo(ci.hCursor, &ii)) {
      hx = (int)ii.xHotspot; hy = (int)ii.yHotspot;
      if (ii.hbmMask) DeleteObject(ii.hbmMask);
      if (ii.hbmColor) DeleteObject(ii.hbmColor);
    }
    int cx = (int)((ci.ptScreenPos.x - originX) * scaleX) - hx;
    int cy = (int)((ci.ptScreenPos.y - originY) * scaleY) - hy;
    if (cx < -64 || cy < -64 || cx > outW || cy > outH) return;
    DrawIconEx(dc(), cx, cy, ci.hCursor, 0, 0, 0, nullptr, DI_NORMAL);
  }
};

static int runVideoLoop(VideoCap& vc, int fps, bool isWindow, HWND hwnd,
                        int monX, int monY, bool mouse) {
  _setmode(_fileno(stdout), _O_BINARY);
  timeBeginPeriod(1); // Sleep preciso: ritmo de quadro sem soluco
  fprintf(stderr, "video %d %d\n", vc.outW, vc.outH);
  fflush(stderr);
  LARGE_INTEGER freq, t0;
  QueryPerformanceFrequency(&freq);
  QueryPerformanceCounter(&t0);
  long long frameNo = 0;
  int blackStreak = 0; bool blackWarned = false, minWarned = false;
  for (;;) {
    // Ritmo fixo: espera ate a hora do proximo quadro (sem acumular atraso).
    long long targetUs = frameNo * 1000000LL / fps;
    for (;;) {
      LARGE_INTEGER now; QueryPerformanceCounter(&now);
      long long elapsedUs = (now.QuadPart - t0.QuadPart) * 1000000LL / freq.QuadPart;
      long long waitUs = targetUs - elapsedUs;
      if (waitUs <= 0) break;
      if (waitUs > 2000) Sleep((DWORD)std::min<long long>(waitUs / 1000 - 1, 50));
      else Sleep(0);
    }
    bool got = false;
    if (isWindow) {
      if (!IsWindow(hwnd)) { fprintf(stderr, "video: janela fechou\n"); return 3; }
      if (IsIconic(hwnd)) {
        if (!minWarned) { fprintf(stderr, "video: janela minimizada, repetindo ultimo quadro\n"); minWarned = true; }
        got = vc.lastGood >= 0; // repete o ultimo bom, sem copiar
      } else {
        minWarned = false;
        RECT r{};
        if (GetWindowRect(hwnd, &r)) {
          int w = std::max(2, (int)(r.right - r.left)), h = std::max(2, (int)(r.bottom - r.top));
          if (vc.ensureSrc(w, h)) {
            BOOL ok = PrintWindow(hwnd, vc.srcMem, PW_RENDERFULLCONTENT);
            if (!ok) ok = PrintWindow(hwnd, vc.srcMem, 0);
            if (ok) {
              if (w == vc.outW && h == vc.outH)
                BitBlt(vc.dc(), 0, 0, vc.outW, vc.outH, vc.srcMem, 0, 0, SRCCOPY);
              else
                StretchBlt(vc.dc(), 0, 0, vc.outW, vc.outH, vc.srcMem, 0, 0, w, h, SRCCOPY);
              if (mouse) vc.drawCursor(r.left, r.top,
                  (double)vc.outW / w, (double)vc.outH / h);
              got = true; // bits[] ja e o quadro (DIB section)
            }
          }
        }
      }
    } else {
      StretchBlt(vc.dc(), 0, 0, vc.outW, vc.outH, vc.screen, monX, monY,
                 vc.srcW, vc.srcH, SRCCOPY | CAPTUREBLT);
      if (mouse) vc.drawCursor(monX, monY,
          (double)vc.outW / vc.srcW, (double)vc.outH / vc.srcH);
      got = true;
    }
    // Qual buffer vai para o pipe: o novo, ou o ultimo bom se falhou.
    int sendIdx = vc.cur;
    if (!got) {
      sendIdx = vc.lastGood >= 0 ? vc.lastGood : vc.cur;
    } else if (!vc.mostlyBlack()) {
      vc.lastGood = vc.cur; blackStreak = 0;
    } else if (++blackStreak == fps * 2 && !blackWarned) {
      blackWarned = true;
      fprintf(stderr, "video: quadros pretos ha 2s (janela protegida/GPU?)\n");
      fflush(stderr);
    }
    if (_write(_fileno(stdout), vc.bits[sendIdx], (unsigned)vc.frameBytes()) != (int)vc.frameBytes())
      return 0; // ffmpeg fechou o pipe: parar limpo
    // Proximo quadro desenha no outro buffer (o ultimo bom fica intacto).
    vc.cur = (vc.lastGood == vc.cur) ? 1 - vc.cur : vc.cur;
    frameNo++;
    // Se atrasou demais (PC sofrendo), ressincroniza em vez de disparar.
    LARGE_INTEGER now; QueryPerformanceCounter(&now);
    long long elapsedUs = (now.QuadPart - t0.QuadPart) * 1000000LL / freq.QuadPart;
    if (elapsedUs - frameNo * 1000000LL / fps > 500000) {
      t0 = now; frameNo = 0;
    }
  }
}

static void dpiAware() {
  HMODULE user32 = GetModuleHandleW(L"user32.dll");
  auto setCtx = (BOOL(WINAPI*)(DPI_AWARENESS_CONTEXT))GetProcAddress(user32, "SetProcessDpiAwarenessContext");
  if (setCtx) setCtx(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
}
static void fitMax(int& w, int& h, int maxH) {
  // Reduz na origem para a qualidade escolhida (teto 1920 de largura e
  // maxH de altura): menos bytes no pipe, menos CPU em todo o caminho.
  double sc = 1.0;
  if (w > 1920) sc = std::min(sc, 1920.0 / w);
  if (maxH > 0 && h > maxH) sc = std::min(sc, (double)maxH / h);
  if (sc < 1.0) { w = std::max(2, (int)(w * sc)); h = std::max(2, (int)(h * sc)); }
}
static int cmdVideoWindow(const char* hwndStr, int fps, bool mouse, int maxH) {
  dpiAware();
  HWND hwnd = (HWND)(uintptr_t)strtoull(hwndStr, nullptr, 10);
  if (!hwnd || !IsWindow(hwnd)) { fprintf(stderr, "video: janela nao existe mais\n"); return 3; }
  // Escolheu janela minimizada: abre ela de novo para capturar de
  // verdade (minimizada nao tem imagem; repetir quadro preto nao serve).
  if (IsIconic(hwnd)) {
    ShowWindow(hwnd, SW_RESTORE);
    for (int i = 0; i < 40 && IsIconic(hwnd); i++) Sleep(50);
    Sleep(250); // deixa ela redesenhar antes do primeiro quadro
  }
  RECT r{};
  if (!GetWindowRect(hwnd, &r)) { fprintf(stderr, "video: sem retangulo da janela\n"); return 3; }
  int w = (int)(r.right - r.left), h = (int)(r.bottom - r.top);
  if (w < 16 || h < 16) { fprintf(stderr, "video: janela pequena demais\n"); return 3; }
  fitMax(w, h, maxH);
  VideoCap vc;
  if (!vc.init(w, h)) { fprintf(stderr, "video: nao consegui criar bitmap\n"); return 1; }
  return runVideoLoop(vc, fps, true, hwnd, 0, 0, mouse);
}
static int cmdVideoMonitor(int x, int y, int w, int h, int fps, bool mouse, int maxH) {
  dpiAware();
  if (w < 16 || h < 16) { fprintf(stderr, "video: monitor invalido\n"); return 3; }
  int outW = w, outH = h;
  fitMax(outW, outH, maxH);
  VideoCap vc;
  if (!vc.init(outW, outH)) { fprintf(stderr, "video: nao consegui criar bitmap\n"); return 1; }
  vc.srcW = w; vc.srcH = h; // tamanho real do monitor (origem do StretchBlt)
  return runVideoLoop(vc, fps, false, nullptr, x, y, mouse);
}

int main(int argc, char** argv) {
  std::string mode = argc > 1 ? argv[1] : "";
  if (mode == "list") return cmdList();
  if (mode == "audio-info") return cmdAudioInfo();
  if (mode == "audio") return cmdAudio();
  if (mode == "video-window" && argc > 2)
    return cmdVideoWindow(argv[2], argc > 3 ? std::max(1, std::min(60, atoi(argv[3]))) : 30,
                          argc > 4 && argv[4][0] == '1',
                          argc > 5 ? atoi(argv[5]) : 0);
  if (mode == "video-monitor" && argc > 5)
    return cmdVideoMonitor(atoi(argv[2]), atoi(argv[3]), atoi(argv[4]), atoi(argv[5]),
                           argc > 6 ? std::max(1, std::min(60, atoi(argv[6]))) : 30,
                           argc > 7 && argv[7][0] == '1',
                           argc > 8 ? atoi(argv[8]) : 0);
  fprintf(stderr, "uso: golem-capture list|audio-info|audio|video-window|video-monitor\n");
  return 2;
}
