import { useState, useEffect } from "react";
import { 
  Folder, 
  FileCode, 
  Send, 
  Database, 
  Terminal, 
  RefreshCw, 
  Trash2, 
  Copy, 
  Check, 
  Play, 
  ShieldCheck, 
  MessageSquare, 
  UserCheck, 
  Server,
  Layers,
  HelpCircle
} from "lucide-react";
import { kotlinFiles } from "./data/kotlinCode";
import { DatabaseState, SourceFile } from "./types";

export default function App() {
  // IDE / Code Files state
  const [selectedFile, setSelectedFile] = useState<SourceFile>(kotlinFiles[0]);
  const [copiedFile, setCopiedFile] = useState<boolean>(false);

  // Playground state
  const [activePlayTab, setActivePlayTab] = useState<"client" | "persistence" | "logs">("client");
  const [httpMethod, setHttpMethod] = useState<string>("POST");
  const [httpPath, setHttpPath] = useState<string>("/register");
  const [httpHeaders, setHttpHeaders] = useState<string>("Content-Type: application/json\nAuthorization: Bearer [TOKEN]");
  const [httpBody, setHttpBody] = useState<string>(
    JSON.stringify({ username: "alex", password: "123" }, null, 2)
  );

  // Authentication reference saved in storage
  const [savedToken, setSavedToken] = useState<string>("");
  const [savedUsername, setSavedUsername] = useState<string>("");

  // Server state loaded from mock database files
  const [dbState, setDbState] = useState<DatabaseState>({
    users: [],
    sessions: [],
    messages: [],
    logs: []
  });

  // Client request feedback
  const [requestLoading, setRequestLoading] = useState<boolean>(false);
  const [rawResponse, setRawResponse] = useState<string>("");
  const [responseStatus, setResponseStatus] = useState<number | null>(null);

  // Refresh interval key for files monitoring
  const [tick, setTick] = useState<number>(0);

  // Load current file states from Express server (real persistent storage)
  useEffect(() => {
    fetch("/api/admin/files")
      .then((res) => {
        if (!res.ok) throw new Error("Server error");
        return res.json();
      })
      .then((data) => {
        setDbState(data);
      })
      .catch((err) => {
        console.error("Failed loading file state:", err);
      });
  }, [tick]);

  // Keep a steady tick to auto-update log files and databases inside the sandbox
  useEffect(() => {
    const timer = setInterval(() => {
      setTick((t) => t + 1);
    }, 4000);
    return () => clearInterval(timer);
  }, []);

  const handleCopyCode = () => {
    navigator.clipboard.writeText(selectedFile.content);
    setCopiedFile(true);
    setTimeout(() => setCopiedFile(false), 2000);
  };

  const handleResetDatabase = async () => {
    if (!window.confirm("Вы уверены, что хотите полностью стереть сохраненные файлы (users.json, sessions.json, messages.json, server.log)?")) {
      return;
    }
    try {
      const res = await fetch("/api/admin/reset", { method: "POST" });
      if (res.ok) {
        setSavedToken("");
        setSavedUsername("");
        setRawResponse("HTTP/1.1 200 OK\nContent-Type: application/json\nConnection: close\n\n{\n  \"success\": true,\n  \"message\": \"Состояние файлов сервера сброшено\"\n}");
        setResponseStatus(200);
        setTick((t) => t + 1);
      }
    } catch (err) {
      alert("Ошибка сброса файлов");
    }
  };

  const handleSimulateMultithreading = async () => {
    try {
      // Send 5 parallel requests to simulate concurrent socket threads
      await Promise.all([
        fetch("/api/admin/simulate-log", { method: "POST" }),
        fetch("/api/admin/simulate-log", { method: "POST" }),
        fetch("/api/admin/simulate-log", { method: "POST" }),
        fetch("/api/admin/simulate-log", { method: "POST" }),
        fetch("/api/admin/simulate-log", { method: "POST" })
      ]);
      setTick((t) => t + 1);
      setActivePlayTab("logs");
    } catch (err) {
      console.error(err);
    }
  };

  const executeHttpRequest = async () => {
    setRequestLoading(true);
    setRawResponse("");
    setResponseStatus(null);

    // Format path
    const targetUrl = `/api${httpPath}`;

    // Format headers
    const parsedHeaders: Record<string, string> = {
      "Content-Type": "application/json"
    };

    if (savedToken) {
      parsedHeaders["Authorization"] = `Bearer ${savedToken}`;
    }

    try {
      const options: RequestInit = {
        method: httpMethod,
        headers: parsedHeaders,
      };

      if (httpMethod !== "GET" && httpMethod !== "DELETE") {
        options.body = httpBody;
      }

      const startTime = Date.now();
      const res = await fetch(targetUrl, options);
      const latency = Date.now() - startTime;

      const contentType = res.headers.get("content-type") || "application/json";
      let resBodyText = "";
      try {
        const jsonBody = await res.json();
        resBodyText = JSON.stringify(jsonBody, null, 2);

        // Keep track of emitted tokens/usernames to facilitate easy requests flows
        if (httpPath === "/login" && res.status === 200 && jsonBody.token) {
          setSavedToken(jsonBody.token);
          // Prefill author details for demo convenience
          try {
            const bodyObj = JSON.parse(httpBody);
            setSavedUsername(bodyObj.username || "alex");
          } catch {
            setSavedUsername("authenticated_user");
          }
        }
      } catch (e) {
        resBodyText = await res.text();
      }

      setResponseStatus(res.status);

      // Reconstruct raw socket style response headers output matching Kotlin HttpWriter output
      const statusTextMap: Record<number, string> = {
        200: "OK",
        201: "Created",
        400: "Bad Request",
        401: "Unauthorized",
        403: "Forbidden",
        404: "Not Found",
        500: "Internal Server Error"
      };
      const statusText = statusTextMap[res.status] || "Unknown Status";

      const headersString = [
        `HTTP/1.1 ${res.status} ${statusText}`,
        `Content-Type: ${contentType}`,
        `Content-Length: ${new Blob([resBodyText]).size}`,
        `Connection: close`,
        `Access-Control-Allow-Origin: *`,
        `X-Simulated-By: KotlinHttpWriter`,
        `X-Socket-Latency: ${latency}ms`
      ].join("\n");

      setRawResponse(`${headersString}\n\n${resBodyText}`);
      setTick((t) => t + 1);
    } catch (err: any) {
      setResponseStatus(500);
      setRawResponse(`HTTP/1.1 500 Internal Server Error\nContent-Type: text/plain\nConnection: close\n\nSocket error communicating with Kotlin Service Simulator: \n${err?.message || err}`);
    } finally {
      setRequestLoading(false);
    }
  };

  // Helper selectors to quickly pre-populate standard test requests
  const selectQuickAction = (action: "register" | "login" | "create_msg" | "list_msgs" | "delete_msg") => {
    switch (action) {
      case "register":
        setHttpMethod("POST");
        setHttpPath("/register");
        setHttpBody(JSON.stringify({ username: "alex", password: "123" }, null, 2));
        break;
      case "login":
        setHttpMethod("POST");
        setHttpPath("/login");
        setHttpBody(JSON.stringify({ username: "alex", password: "123" }, null, 2));
        break;
      case "create_msg":
        setHttpMethod("POST");
        setHttpPath("/messages");
        setHttpBody(JSON.stringify({ text: "Hello world! This is my first handmade HTTP message." }, null, 2));
        break;
      case "list_msgs":
        setHttpMethod("GET");
        setHttpPath("/messages");
        setHttpBody("");
        break;
      case "delete_msg":
        setHttpMethod("DELETE");
        // Pull last message index if exists, otherwise default to /messages/1
        const lastId = dbState.messages.length > 0 ? dbState.messages[dbState.messages.length - 1].id : 1;
        setHttpPath(`/messages/${lastId}`);
        setHttpBody("");
        break;
    }
    setActivePlayTab("client");
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-150 font-sans flex flex-col antialiased relative overflow-hidden">
      
      {/* Background Glowing Blobs */}
      <div className="absolute inset-0 pointer-events-none z-0 overflow-hidden">
        <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-indigo-600/15 rounded-full blur-[120px]"></div>
        <div className="absolute bottom-[5%] right-[-5%] w-[45%] h-[45%] bg-cyan-600/15 rounded-full blur-[100px]"></div>
        <div className="absolute top-[40%] right-[30%] w-[30%] h-[30%] bg-purple-600/10 rounded-full blur-[100px]"></div>
      </div>

      {/* Dynamic Navigation Header */}
      <header className="bg-slate-900/40 backdrop-blur-xl border-b border-white/10 sticky top-0 z-50 px-6 py-4 flex flex-wrap items-center justify-between gap-4 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="bg-indigo-500/25 text-indigo-300 p-2.5 rounded-xl flex items-center justify-center border border-indigo-500/30 shadow-lg shadow-indigo-500/10">
            <Server className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-white tracking-tight flex items-center gap-2">
              Kotlin TCP HTTP Server
              <span className="text-xs font-semibold bg-indigo-500/10 text-indigo-300 px-2.5 py-0.5 rounded-md border border-indigo-500/20">
                Playground Workspace
              </span>
            </h1>
            <p className="text-xs text-slate-400 font-normal">
              Архитектурный шаблон backend-сервиса на Kotlin с ручной имплементацией протокола HTTP и TCP-сокетов
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {savedUsername && (
            <div className="flex items-center gap-2 bg-emerald-500/10 text-emerald-300 px-3 py-1.5 rounded-lg border border-emerald-500/20 text-xs font-medium">
              <UserCheck className="w-4 h-4 text-emerald-400" />
              Вошел как: <span className="font-bold text-white">{savedUsername}</span>
            </div>
          )}
          <button
            onClick={handleResetDatabase}
            className="flex items-center gap-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 px-3.5 py-1.5 rounded-lg border border-rose-500/20 text-xs font-semibold transition cursor-pointer"
            title="Очистить все JSON базы данных и лог"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Сброс файлов
          </button>
          <button
            onClick={() => setTick((t) => t + 1)}
            className="p-1.5 text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg transition cursor-pointer"
            title="Refresh database state manually"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Structural Layout Grid */}
      <main className="flex-1 max-w-[1720px] w-full mx-auto grid grid-cols-1 xl:grid-cols-12 gap-6 p-6 z-10 relative">
        
        {/* LEFT COLUMN: Visual File Explorer / Embedded Code IDE (7 Cols) */}
        <div className="xl:col-span-7 flex flex-col bg-slate-900/40 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl overflow-hidden h-[calc(100vh-140px)] min-h-[500px]">
          
          {/* Package Architecture Breadcrumbs Banner */}
          <div className="bg-white/5 border-b border-white/10 p-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-300 bg-white/5 px-3 py-1 rounded-md border border-white/5">
              <Layers className="w-3.5 h-3.5 text-indigo-400" />
              <span>Архитектура: data → repository → service → controller → server</span>
            </div>
            
            <button
              onClick={handleCopyCode}
              className="flex items-center gap-1 bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-slate-200 hover:text-white font-medium px-2.5 py-1.5 rounded-md transition select-none active:scale-95 cursor-pointer"
            >
              {copiedFile ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-400 font-semibold">Скопировано!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-400" />
                  <span>Копировать код</span>
                </>
              )}
            </button>
          </div>

          <div className="flex flex-1 overflow-hidden">
            {/* File explorer panel tree */}
            <aside className="w-64 bg-slate-950/40 border-r border-white/10 overflow-y-auto flex flex-col shrink-0">
              <div className="p-3 text-xs font-bold text-slate-400 tracking-wider uppercase border-b border-white/5">
                📦 Kotlin Проект
              </div>
              <div className="p-1.5 space-y-1 flex-1">
                {/* Virtual directory tree */}

                {/* 1. DATA folder */}
                <div>
                  <div className="flex items-center gap-1 px-3 py-1 text-xs font-semibold text-slate-400">
                    <Folder className="w-3.5 h-3.5 text-indigo-400 fill-indigo-500/10" />
                    <span>data / models</span>
                  </div>
                  <div className="pl-4 space-y-0.5">
                    {kotlinFiles.filter(f => f.path.includes("/data/")).map((file) => (
                      <button
                        key={file.name}
                        onClick={() => setSelectedFile(file)}
                        className={`w-full flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md font-medium text-left transition cursor-pointer ${
                          selectedFile.name === file.name 
                            ? "bg-indigo-500/20 text-indigo-300 border-l-2 border-indigo-500 font-semibold" 
                            : "text-slate-400 hover:bg-white/5 hover:text-slate-200"
                        }`}
                      >
                        <FileCode className="w-3.5 h-3.5 opacity-70" />
                        <span>{file.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* 2. REPOSITORY folder */}
                <div className="pt-2">
                  <div className="flex items-center gap-1 px-3 py-1 text-xs font-semibold text-slate-400">
                    <Folder className="w-3.5 h-3.5 text-amber-500 fill-amber-500/10" />
                    <span>repository / files</span>
                  </div>
                  <div className="pl-4 space-y-0.5">
                    {kotlinFiles.filter(f => f.path.includes("/repository/")).map((file) => (
                      <button
                        key={file.name}
                        onClick={() => setSelectedFile(file)}
                        className={`w-full flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md font-medium text-left transition cursor-pointer ${
                          selectedFile.name === file.name 
                            ? "bg-indigo-500/20 text-indigo-300 border-l-2 border-indigo-500 font-semibold" 
                            : "text-slate-400 hover:bg-white/5 hover:text-slate-200"
                        }`}
                      >
                        <FileCode className="w-3.5 h-3.5 opacity-70" />
                        <span>{file.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* 3. SERVICE folder */}
                <div className="pt-2">
                  <div className="flex items-center gap-1 px-3 py-1 text-xs font-semibold text-slate-400">
                    <Folder className="w-3.5 h-3.5 text-emerald-500 fill-emerald-500/10" />
                    <span>service / logic</span>
                  </div>
                  <div className="pl-4 space-y-0.5">
                    {kotlinFiles.filter(f => f.path.includes("/service/")).map((file) => (
                      <button
                        key={file.name}
                        onClick={() => setSelectedFile(file)}
                        className={`w-full flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md font-medium text-left transition cursor-pointer ${
                          selectedFile.name === file.name 
                            ? "bg-indigo-500/20 text-indigo-300 border-l-2 border-indigo-500 font-semibold" 
                            : "text-slate-400 hover:bg-white/5 hover:text-slate-200"
                        }`}
                      >
                        <FileCode className="w-3.5 h-3.5 opacity-70" />
                        <span>{file.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* 4. CONTROLLER folder */}
                <div className="pt-2">
                  <div className="flex items-center gap-1 px-3 py-1 text-xs font-semibold text-slate-400">
                    <Folder className="w-3.5 h-3.5 text-rose-500 fill-rose-500/10" />
                    <span>controller / router</span>
                  </div>
                  <div className="pl-4 space-y-0.5">
                    {kotlinFiles.filter(f => f.path.includes("/controller/")).map((file) => (
                      <button
                        key={file.name}
                        onClick={() => setSelectedFile(file)}
                        className={`w-full flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md font-medium text-left transition cursor-pointer ${
                          selectedFile.name === file.name 
                            ? "bg-indigo-500/20 text-indigo-300 border-l-2 border-indigo-500 font-semibold" 
                            : "text-slate-400 hover:bg-white/5 hover:text-slate-200"
                        }`}
                      >
                        <FileCode className="w-3.5 h-3.5 opacity-70" />
                        <span>{file.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* 5. SERVER socket module folder */}
                <div className="pt-2">
                  <div className="flex items-center gap-1 px-3 py-1 text-xs font-semibold text-slate-400">
                    <Folder className="w-3.5 h-3.5 text-sky-500 fill-sky-500/10" />
                    <span>server / tcp / socket</span>
                  </div>
                  <div className="pl-4 space-y-0.5">
                    {kotlinFiles.filter(f => f.path.includes("/server/")).map((file) => (
                      <button
                        key={file.name}
                        onClick={() => setSelectedFile(file)}
                        className={`w-full flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md font-medium text-left transition cursor-pointer ${
                          selectedFile.name === file.name 
                            ? "bg-indigo-500/20 text-indigo-300 border-l-2 border-indigo-500 font-semibold" 
                            : "text-slate-400 hover:bg-white/5 hover:text-slate-200"
                        }`}
                      >
                        <FileCode className="w-3.5 h-3.5 opacity-70" />
                        <span>{file.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Root Files */}
                <div className="pt-2">
                  <div className="px-3 py-1 text-xs font-semibold text-slate-450 uppercase tracking-wide">
                    Корневой каталог
                  </div>
                  <div className="pl-2 space-y-0.5">
                    {kotlinFiles.filter(f => !f.path.includes("/") || f.path.startsWith("kotlin-")).map((file) => (
                      <button
                        key={file.name}
                        onClick={() => setSelectedFile(file)}
                        className={`w-full flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md font-medium text-left transition cursor-pointer ${
                          selectedFile.name === file.name 
                            ? "bg-indigo-500/20 text-indigo-300 border-l-2 border-indigo-500 font-semibold" 
                            : "text-slate-400 hover:bg-white/5 hover:text-slate-200"
                        }`}
                      >
                        <FileCode className="w-3.5 h-3.5 text-slate-400 opacity-80" />
                        <span>{file.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

              </div>
              
              <div className="p-3.5 bg-slate-950/60 border-t border-white/10 mt-auto text-[11px] text-slate-400 shadow-inner">
                <p className="font-semibold text-slate-300 mb-1 flex items-center gap-1">
                  <HelpCircle className="w-3.5 h-3.5 text-indigo-400" /> 
                  Локальный запуск на ПК:
                </p>
                <code className="block bg-slate-950 text-indigo-300 border border-white/5 p-1.5 rounded-md font-mono text-[10px] break-all leading-tight select-all font-semibold">
                  ./gradlew run
                </code>
              </div>
            </aside>

            {/* Micro IDE Code Text Area */}
            <main className="flex-1 bg-slate-950/60 text-slate-200 flex flex-col font-mono overflow-auto relative">
              <div className="absolute top-3 right-4 z-10 bg-white/5 backdrop-blur-md text-slate-300 text-[10px] px-2 py-0.5 rounded border border-white/10 font-bold font-mono">
                {selectedFile.language.toUpperCase()}
              </div>
              <div className="p-4 select-text leading-relaxed text-[12.5px] whitespace-pre flex gap-4 min-w-max">
                <div className="text-slate-600 select-none text-right font-mono pr-2 border-r border-white/5 shrink-0 select-none">
                  {selectedFile.content.split("\n").map((_, i) => (
                    <div key={i}>{i + 1}</div>
                  ))}
                </div>
                <div className="text-slate-100 select-text font-mono tracking-wide leading-relaxed">
                  {selectedFile.content}
                </div>
              </div>
            </main>
          </div>
          
          {/* Active File Name footer info */}
          <div className="bg-white/5 border-t border-white/10 px-4 py-2 text-[11px] text-slate-400 font-medium flex justify-between">
            <span>Локальный путь: <code className="bg-white/5 border border-white/5 px-1.5 py-0.5 rounded text-indigo-300 font-mono">{selectedFile.path}</code></span>
            <span>Кодировка: UTF-8</span>
          </div>

        </div>

        {/* RIGHT COLUMN: Interactive Simulator Sandbox (5 Cols) */}
        <div className="xl:col-span-5 flex flex-col bg-slate-900/40 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl overflow-hidden h-[calc(100vh-140px)] min-h-[500px]">
          
          {/* Navigation sub-tabs inside sandbox */}
          <div className="bg-white/5 border-b border-white/10 p-2 flex items-center justify-between">
            <div className="flex gap-1.5">
              <button
                onClick={() => setActivePlayTab("client")}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activePlayTab === "client" 
                    ? "bg-indigo-500/25 text-white border border-indigo-500/30 shadow-lg shadow-indigo-500/10" 
                    : "text-slate-300 hover:bg-white/5 hover:text-white"
                }`}
              >
                <Send className="w-3.5 h-3.5" />
                HTTP Клиент
              </button>
              <button
                onClick={() => setActivePlayTab("persistence")}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                  activePlayTab === "persistence" 
                    ? "bg-indigo-500/25 text-white border border-indigo-500/30 shadow-lg shadow-indigo-500/10" 
                    : "text-slate-300 hover:bg-white/5 hover:text-white"
                }`}
              >
                <Database className="w-3.5 h-3.5" />
                Состояние файлов
              </button>
              <button
                onClick={() => setActivePlayTab("logs")}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activePlayTab === "logs" 
                    ? "bg-indigo-500/25 text-white border border-indigo-500/30 shadow-lg shadow-indigo-500/10" 
                    : "text-slate-300 hover:bg-white/5 hover:text-white"
                }`}
              >
                <Terminal className="w-3.5 h-3.5" />
                Логи сервера
              </button>
            </div>
            
            <div className="text-[10px] text-slate-450 font-bold tracking-wider uppercase pr-2">
              СИНД КЛИЕНТ
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4.5 bg-slate-950/20">
            
            {/* SUBTAB 1: HTTP Client Dashboard */}
            {activePlayTab === "client" && (
              <div className="space-y-4">
                
                {/* Preconfigured Test Actions helper row */}
                <div>
                  <span className="text-[10.5px] font-bold text-slate-400 tracking-wider uppercase block mb-2">
                    Быстрые Тесты Сценариев:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      onClick={() => selectQuickAction("register")}
                      className="px-2.5 py-1.5 bg-white/5 border border-white/10 text-slate-200 hover:border-indigo-400 hover:text-white rounded-lg text-xs font-semibold transition flex items-center gap-1 text-[11px] cursor-pointer hover:bg-white/10 shadow-sm"
                    >
                      <UserCheck className="w-3 h-3 text-indigo-400" />
                      1. Регистрация
                    </button>
                    <button
                      onClick={() => selectQuickAction("login")}
                      className="px-2.5 py-1.5 bg-white/5 border border-white/10 text-slate-200 hover:border-indigo-400 hover:text-white rounded-lg text-xs font-semibold transition flex items-center gap-1 text-[11px] cursor-pointer hover:bg-white/10 shadow-sm"
                    >
                      <ShieldCheck className="w-3 h-3 text-amber-400" />
                      2. Авторизоваться
                    </button>
                    <button
                      onClick={() => selectQuickAction("create_msg")}
                      className="px-2.5 py-1.5 bg-white/5 border border-white/10 text-slate-200 hover:border-indigo-400 hover:text-white rounded-lg text-xs font-semibold transition flex items-center gap-1 text-[11px] cursor-pointer hover:bg-white/10 shadow-sm"
                    >
                      <MessageSquare className="w-3 h-3 text-emerald-400" />
                      3. Создать сообщение
                    </button>
                    <button
                      onClick={() => selectQuickAction("list_msgs")}
                      className="px-2.5 py-1.5 bg-white/5 border border-white/10 text-slate-200 hover:border-indigo-400 hover:text-white rounded-lg text-xs font-semibold transition flex items-center gap-1 text-[11px] cursor-pointer hover:bg-white/10 shadow-sm"
                    >
                      <Database className="w-3 h-3 text-sky-400" />
                      4. Получить сообщения
                    </button>
                    <button
                      onClick={() => selectQuickAction("delete_msg")}
                      className="px-2.5 py-1.5 bg-white/5 border border-white/10 text-slate-200 hover:border-indigo-400 hover:text-white rounded-lg text-xs font-semibold transition flex items-center gap-1 text-[11px] cursor-pointer hover:bg-white/10 shadow-sm"
                    >
                      <Trash2 className="w-3 h-3 text-rose-400" />
                      5. Удалить сообщение
                    </button>
                  </div>
                </div>

                <div className="bg-white/5 p-4.5 rounded-xl border border-white/10 shadow-lg space-y-4">
                  {/* Method & Path Selector */}
                  <div className="flex gap-2">
                    <select
                      value={httpMethod}
                      onChange={(e) => setHttpMethod(e.target.value)}
                      className="bg-slate-900 text-slate-100 border border-white/10 hover:bg-slate-800 font-bold text-xs uppercase px-3 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer text-center"
                    >
                      <option value="GET">GET</option>
                      <option value="POST">POST</option>
                      <option value="DELETE">DELETE</option>
                    </select>

                    <div className="flex-1 relative flex items-center">
                      <span className="absolute left-3 text-slate-450 text-xs font-mono select-none">/api</span>
                      <input
                        type="text"
                        value={httpPath}
                        onChange={(e) => setHttpPath(e.target.value)}
                        placeholder="/register or /messages"
                        className="w-full text-xs font-mono bg-slate-950/40 border border-white/10 rounded-lg pl-11 pr-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:bg-slate-950 focus:ring-2 focus:ring-indigo-500 font-semibold"
                      />
                    </div>
                  </div>

                  {/* Authorization Token Reference state */}
                  <div className="bg-indigo-500/10 p-3 rounded-lg border border-indigo-500/20 flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10.5px] font-bold text-indigo-300 tracking-wider uppercase flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Authorization Header Session:
                      </span>
                      {savedToken && (
                        <button 
                          onClick={() => setSavedToken("")}
                          className="text-[10px] text-rose-400 hover:text-rose-300 hover:underline font-bold cursor-pointer"
                        >
                          Очистить токен
                        </button>
                      )}
                    </div>
                    <div className="flex gap-2 items-center">
                      <input
                        type="text"
                        value={savedToken}
                        onChange={(e) => setSavedToken(e.target.value)}
                        placeholder="OAuth Token (Автоматически подставляется после 'Auth login')"
                        className="w-full text-[11px] font-mono bg-slate-950/55 border border-white/10 rounded-md px-2.5 py-1 text-slate-200 placeholder-slate-500 outline-none focus:ring-1 focus:ring-indigo-500"
                      />
                    </div>
                  </div>

                  {/* Body Editor (Disabled for GET queries) */}
                  {(httpMethod === "POST") ? (
                    <div>
                      <label className="block text-[10.5px] font-bold text-slate-400 tracking-wider uppercase mb-1.5">
                        Тело HTTP-Запроса (JSON):
                      </label>
                      <textarea
                        value={httpBody}
                        onChange={(e) => setHttpBody(e.target.value)}
                        rows={5}
                        className="w-full text-xs font-mono bg-slate-950/70 text-slate-100 p-3 rounded-lg border border-white/10 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-400 bg-white/5 border border-dashed border-white/10 rounded-lg p-4 text-center">
                      Параметры тела не требуются для HTTP метода {httpMethod}.
                    </div>
                  )}

                  {/* Fire Request CTA trigger */}
                  <button
                    onClick={executeHttpRequest}
                    disabled={requestLoading}
                    className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs py-2.5 px-4 rounded-lg shadow-lg hover:shadow-indigo-500/20 transition active:scale-[0.99] flex items-center justify-center gap-1.5 cursor-pointer border border-indigo-500/30"
                  >
                    {requestLoading ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Обработка сокетом...</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4" />
                        <span>Отправить HTTP запрос на сервер</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Response RAW Block Visual */}
                {rawResponse && (
                  <div className="bg-white/5 rounded-xl border border-white/10 shadow-lg overflow-hidden">
                    <div className="bg-white/5 px-4 py-2 text-xs font-bold text-slate-300 flex justify-between items-center border-b border-white/10">
                      <span>HTTP ОТВЕТ СЕРВЕРА</span>
                      {responseStatus && (
                        <span className={`px-2.5 py-0.5 rounded text-[10px] font-bold tracking-wider ${
                          responseStatus >= 200 && responseStatus < 300 
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30" 
                            : responseStatus >= 400 && responseStatus < 500 
                              ? "bg-amber-500/20 text-amber-300 border border-amber-500/30" 
                              : "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                        }`}>
                          {responseStatus} {responseStatus === 200 ? "OK" : responseStatus === 201 ? "Created" : "Error"}
                        </span>
                      )}
                    </div>
                    <pre className="p-4 bg-slate-950/80 text-emerald-300 border-t border-white/5 text-xs font-mono leading-relaxed overflow-x-auto whitespace-pre select-text min-h-[140px] max-h-[300px] shadow-inner">
                      {rawResponse}
                    </pre>
                  </div>
                )}

              </div>
            )}

            {/* SUBTAB 2: Auditing State Files (users.json sessions.json messages.json) */}
            {activePlayTab === "persistence" && (
              <div className="space-y-4">
                
                <div className="bg-indigo-500/10 border border-indigo-500/30 p-4.5 rounded-xl">
                  <h3 className="text-xs font-bold text-indigo-200 mb-1 flex items-center gap-1">
                    <Database className="w-4 h-4" />
                    Файловое Хранилище (JSON База Данных)
                  </h3>
                  <p className="text-[11.5px] text-indigo-300/90 leading-normal font-medium">
                    В Kotlin UserRepository, SessionRepository и MessageRepository сериализуют списки объектов в файлы на жестком диске. Ниже вы видите реальное текущее содержимое этих файлов в песочнице:
                  </p>
                </div>

                {/* Part 1: Users file */}
                <div className="bg-white/5 p-4 rounded-xl border border-white/10 shadow-xl">
                  <div className="flex justify-between items-center mb-2.5 border-b border-white/10 pb-2">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                      <code className="text-xs text-indigo-300 font-bold bg-indigo-500/15 border border-indigo-500/20 px-1.5 py-0.5 rounded">users.json</code>
                      <span className="text-slate-400 font-normal">Зарегистрировано: {dbState.users.length}</span>
                    </span>
                  </div>
                  
                  {dbState.users.length === 0 ? (
                    <p className="text-[11px] text-slate-500 italic">Файл пуст. Зарегистрируйте пользователя через POST /register!</p>
                  ) : (
                    <div className="overflow-x-auto max-h-[160px]">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-white/5 text-slate-300 font-semibold border-b border-white/10">
                            <th className="p-2">Username</th>
                            <th className="p-2">Password SHA-256 Hash</th>
                          </tr>
                        </thead>
                        <tbody>
                          {dbState.users.map((u, i) => (
                            <tr key={i} className="hover:bg-white/5 border-b border-white/5 transition-colors">
                              <td className="p-2 font-semibold text-slate-200">{u.username}</td>
                              <td className="p-2 font-mono text-[10px] text-slate-450 truncate max-w-sm" title={u.passwordHash}>{u.passwordHash}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Part 2: Sessions file */}
                <div className="bg-white/5 p-4 rounded-xl border border-white/10 shadow-xl">
                  <div className="flex justify-between items-center mb-2.5 border-b border-white/10 pb-2">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                      <code className="text-xs text-amber-300 font-bold bg-amber-500/15 border border-amber-500/20 px-1.5 py-0.5 rounded">sessions.json</code>
                      <span className="text-slate-400 font-normal">Сессий: {dbState.sessions.length}</span>
                    </span>
                  </div>
                  
                  {dbState.sessions.length === 0 ? (
                    <p className="text-[11px] text-slate-500 italic">Сессии отсутствуют. Авторизуйтесь под пользователем через POST /login!</p>
                  ) : (
                    <div className="overflow-x-auto max-h-[160px]">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-white/5 text-slate-300 font-semibold border-b border-white/10">
                            <th className="p-2">Username</th>
                            <th className="p-2">Session Token (Bearer)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {dbState.sessions.map((s, i) => (
                            <tr key={i} className="hover:bg-white/5 border-b border-white/5 transition-colors">
                              <td className="p-2 font-semibold text-slate-200">{s.username}</td>
                              <td className="p-2 font-mono text-[11px] text-amber-400 font-bold">{s.token}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Part 3: Messages file */}
                <div className="bg-white/5 p-4 rounded-xl border border-white/10 shadow-xl">
                  <div className="flex justify-between items-center mb-2.5 border-b border-white/10 pb-2">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                      <code className="text-xs text-emerald-300 font-bold bg-emerald-500/15 border border-emerald-500/20 px-1.5 py-0.5 rounded">messages.json</code>
                      <span className="text-slate-400 font-normal">Сообщений: {dbState.messages.length}</span>
                    </span>
                  </div>
                  
                  {dbState.messages.length === 0 ? (
                    <p className="text-[11px] text-slate-500 italic">Сообщений нет. Опубликуйте сообщение с токеном через POST /messages!</p>
                  ) : (
                    <div className="overflow-y-auto max-h-[220px] space-y-2">
                      {dbState.messages.map((m) => (
                        <div key={m.id} className="bg-white/5 p-2.5 rounded-lg border border-white/5 flex flex-col gap-1 relative group hover:bg-white/10 transition">
                          <div className="flex justify-between text-[10px] text-slate-400">
                            <span className="font-bold text-slate-300 flex items-center gap-1">
                              ID: {m.id} | Автор: <span className="text-indigo-300">{m.author}</span>
                            </span>
                            <span>{m.createdAt}</span>
                          </div>
                          <p className="text-xs text-slate-200 font-normal">{m.text}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

              </div>
            )}

            {/* SUBTAB 3: Live Threaded Sockets Terminal Logs */}
            {activePlayTab === "logs" && (
              <div className="space-y-4">
                
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="text-xs text-slate-400 font-medium">
                    Реальное логгирование запросов в файл <code className="bg-white/5 border border-white/10 px-2 py-0.5 rounded text-indigo-300 font-mono text-[11px]">server.log</code>
                  </div>
                  <button
                    onClick={handleSimulateMultithreading}
                    className="flex items-center gap-1.5 bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 border border-indigo-500/30 font-bold text-[10.5px] px-3 py-1.5 rounded-lg transition cursor-pointer shadow-md"
                  >
                    <Terminal className="w-3.5 h-3.5" />
                    Иммитировать нагрузку тредов
                  </button>
                </div>

                {/* Log terminal */}
                <div className="bg-slate-950/80 rounded-xl border border-white/10 shadow-2xl overflow-hidden">
                  <div className="bg-slate-900/40 px-4 py-2 flex items-center justify-between border-b border-white/10">
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full bg-red-500"></span>
                      <span className="w-3 h-3 rounded-full bg-amber-500"></span>
                      <span className="w-3 h-3 rounded-full bg-emerald-500"></span>
                    </div>
                    <span className="text-[11px] font-mono text-slate-400 tracking-wide font-semibold">
                      data/server.log
                    </span>
                  </div>

                  <div className="p-4 text-xs font-mono text-slate-200 space-y-2 select-text overflow-y-auto h-[380px] leading-relaxed">
                    {dbState.logs.length === 0 ? (
                      <div className="text-slate-500 italic py-10 text-center font-normal">
                        Лог пуст. Выполните API запросы, чтобы наполнить лог-файл в формате:<br />
                        <span className="text-indigo-400 not-italic block mt-2 text-[11px]">time | method | path | user(optional)</span>
                      </div>
                    ) : (
                      dbState.logs.map((logLine, index) => {
                        // Highlight sections of logging output
                        const parts = logLine.trim().split(" ");
                        const time = parts[0] || "";
                        const method = parts[1] || "";
                        const path = parts[2] || "";
                        const user = parts[3] || "";

                        let methodColor = "text-[#6272A4]";
                        if (method === "POST") methodColor = "text-emerald-400";
                        if (method === "GET") methodColor = "text-sky-400";
                        if (method === "DELETE") methodColor = "text-rose-400";

                        return (
                          <div key={index} className="flex hover:bg-slate-900 px-1 py-0.5 rounded transition">
                            <span className="text-slate-500 mr-3 select-none pr-3 border-r border-slate-800">{String(index + 1).padStart(3, "0")}</span>
                            <span className="text-[#F8F8F2] select-text">
                              <span className="text-amber-300 mr-2">{time}</span>
                              <span className={`${methodColor} font-bold mr-2 inline-block w-14`}>{method}</span>
                              <span className="text-slate-350 mr-2 inline-block w-28 truncate" title={path}>{path}</span>
                              <span className="text-purple-300 font-semibold">{user}</span>
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                <div className="text-[11.5px] text-slate-450 text-center leading-normal mt-4">
                  Формат записи: <code className="bg-white/5 border border-white/10 px-1.5 py-0.5 rounded text-indigo-300 font-mono">YYYY-MM-DDTHH:mm:ss METHOD PATH USER</code>
                </div>

              </div>
            )}

          </div>

        </div>

      </main>
      
      {/* Footer Design Branding */}
      <footer className="bg-slate-900/20 backdrop-blur-md border-t border-white/10 py-4 px-6 text-center text-xs text-slate-400 font-medium mt-auto relative z-10">
        Разработано в рамках модуля «Кастомные TCP/HTTP Архитектуры в JVM» • Google AI Studio Build 2026
      </footer>

    </div>
  );
}
