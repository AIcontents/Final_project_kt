import { SourceFile } from "../types";

export const kotlinFiles: SourceFile[] = [
  {
    name: "Main.kt",
    path: "src/main/kotlin/com/example/Main.kt",
    language: "kotlin",
    content: `package com.example

import com.example.controller.Router
import com.example.repository.MessageRepository
import com.example.repository.SessionRepository
import com.example.repository.UserRepository
import com.example.server.Logger
import com.example.server.TcpServer
import com.example.service.AuthService
import com.example.service.MessageService
import java.io.File

/**
 * Entry point of our Kotlin TCP/HTTP backend application.
 * Boots the server and injects all modules with explicit architectural separation.
 */
fun main() {
    val port = 8080
    
    // Choose data directories for persistent storage files
    val dataDir = File("data")
    if (!dataDir.exists()) dataDir.mkdirs()

    val usersFile = File(dataDir, "users.json")
    val sessionsFile = File(dataDir, "sessions.json")
    val messagesFile = File(dataDir, "messages.json")
    val logFile = File(dataDir, "server.log")

    // 1. Layer: data / repositories
    val userRepository = UserRepository(usersFile)
    val sessionRepository = SessionRepository(sessionsFile)
    val messageRepository = MessageRepository(messagesFile)

    // 2. Layer: service
    val authService = AuthService(userRepository, sessionRepository)
    val messageService = MessageService(messageRepository)

    // Logger
    val logger = Logger(logFile)

    // 3. Layer: controller / router
    val router = Router(authService, messageService, logger)

    // 4. Layer: server (TCP Sockets, multithreading, HTTP parser/writer)
    val server = TcpServer(port, router)

    // Gracefully handle shutdowns
    Runtime.getRuntime().addShutdownHook(Thread {
        println("[SERVER] Shutting down JVM application...")
        server.stop()
    })

    // Boot
    server.start()
}`
  },
  {
    name: "User.kt",
    path: "src/main/kotlin/com/example/data/User.kt",
    language: "kotlin",
    content: `package com.example.data

import kotlinx.serialization.Serializable

/**
 * Represents a registered user in the system.
 */
@Serializable
data class User(
    val username: String,
    val passwordHash: String // Stored as a simple hash for safety
)`
  },
  {
    name: "Session.kt",
    path: "src/main/kotlin/com/example/data/Session.kt",
    language: "kotlin",
    content: `package com.example.data

import kotlinx.serialization.Serializable

/**
 * Represents an active authenticated session.
 */
@Serializable
data class Session(
    val token: String,
    val username: String,
    val createdAt: String
)`
  },
  {
    name: "Message.kt",
    path: "src/main/kotlin/com/example/data/Message.kt",
    language: "kotlin",
    content: `package com.example.data

import kotlinx.serialization.Serializable

/**
 * Represents a chat message created by an authenticated user.
 */
@Serializable
data class Message(
    val id: Int,
    val author: String,
    val text: String,
    val createdAt: String
)`
  },
  {
    name: "UserRepository.kt",
    path: "src/main/kotlin/com/example/repository/UserRepository.kt",
    language: "kotlin",
    content: `package com.example.repository

import com.example.data.User
import java.io.File
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

/**
 * Handles persistence of User objects inside a JSON file.
 * Thread-safe synchronization ensures clean parallel updates.
 */
class UserRepository(private val file: File) {
    private val lock = Any()
    private val json = Json { prettyPrint = true; ignoreUnknownKeys = true }

    init {
        synchronized(lock) {
            if (!file.exists()) {
                file.parentFile?.mkdirs()
                file.writeText("[]")
            }
        }
    }

    fun getAll(): List<User> {
        synchronized(lock) {
            if (!file.exists()) return emptyList()
            val text = file.readText()
            return if (text.isBlank()) emptyList() else try {
                json.decodeFromString<List<User>>(text)
            } catch (e: Exception) {
                emptyList()
            }
        }
    }

    fun findByUsername(username: String): User? {
        return getAll().find { it.username.equals(username, ignoreCase = true) }
    }

    fun save(user: User): Boolean {
        synchronized(lock) {
            val users = getAll().toMutableList()
            if (users.any { it.username.equals(user.username, ignoreCase = true) }) {
                return false // Already exists
            }
            users.add(user)
            val text = json.encodeToString(users)
            file.writeText(text)
            return true
        }
    }
}`
  },
  {
    name: "SessionRepository.kt",
    path: "src/main/kotlin/com/example/repository/SessionRepository.kt",
    language: "kotlin",
    content: `package com.example.repository

import com.example.data.Session
import java.io.File
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

/**
 * Handles persistence of authenticated user sessions inside a JSON file.
 * Thread-safe synchronization ensures clean parallel updates.
 */
class SessionRepository(private val file: File) {
    private val lock = Any()
    private val json = Json { prettyPrint = true; ignoreUnknownKeys = true }

    init {
        synchronized(lock) {
            if (!file.exists()) {
                file.parentFile?.mkdirs()
                file.writeText("[]")
            }
        }
    }

    fun getAll(): List<Session> {
        synchronized(lock) {
            if (!file.exists()) return emptyList()
            val text = file.readText()
            return if (text.isBlank()) emptyList() else try {
                json.decodeFromString<List<Session>>(text)
            } catch (e: Exception) {
                emptyList()
            }
        }
    }

    fun findByToken(token: String): Session? {
        return getAll().find { it.token == token }
    }

    fun save(session: Session) {
        synchronized(lock) {
            val sessions = getAll().toMutableList()
            // Remove previous sessions for this user to avoid duplication
            sessions.removeIf { it.username.equals(session.username, ignoreCase = true) }
            sessions.add(session)
            file.writeText(json.encodeToString(sessions))
        }
    }

    fun deleteByToken(token: String) {
        synchronized(lock) {
            val sessions = getAll().toMutableList()
            if (sessions.removeIf { it.token == token }) {
                file.writeText(json.encodeToString(sessions))
            }
        }
    }
}`
  },
  {
    name: "MessageRepository.kt",
    path: "src/main/kotlin/com/example/repository/MessageRepository.kt",
    language: "kotlin",
    content: `package com.example.repository

import com.example.data.Message
import java.io.File
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

/**
 * Handles persistence and operations on Messages inside a JSON file.
 * Automatically handles sequential ID generation and thread safety.
 */
class MessageRepository(private val file: File) {
    private val lock = Any()
    private val json = Json { prettyPrint = true; ignoreUnknownKeys = true }

    init {
        synchronized(lock) {
            if (!file.exists()) {
                file.parentFile?.mkdirs()
                file.writeText("[]")
            }
        }
    }

    fun getAll(): List<Message> {
        synchronized(lock) {
            if (!file.exists()) return emptyList()
            val text = file.readText()
            return if (text.isBlank()) emptyList() else try {
                json.decodeFromString<List<Message>>(text)
            } catch (e: Exception) {
                emptyList()
            }
        }
    }

    fun findById(id: Int): Message? {
        return getAll().find { it.id == id }
    }

    fun save(text: String, author: String): Message {
        synchronized(lock) {
            val messages = getAll().toMutableList()
            // Sequential ID generation
            val nextId = (messages.map { it.id }.maxOrNull() ?: 0) + 1
            val timestamp = LocalDateTime.now().format(DateTimeFormatter.ISO_LOCAL_DATE_TIME)
            
            val message = Message(
                id = nextId,
                author = author,
                text = text,
                createdAt = timestamp
            )
            messages.add(message)
            file.writeText(json.encodeToString(messages))
            return message
        }
    }

    fun delete(id: Int): Boolean {
        synchronized(lock) {
            val messages = getAll().toMutableList()
            val initialSize = messages.size
            messages.removeIf { it.id == id }
            if (messages.size < initialSize) {
                file.writeText(json.encodeToString(messages))
                return true
            }
            return false
        }
    }
}`
  },
  {
    name: "AuthService.kt",
    path: "src/main/kotlin/com/example/service/AuthService.kt",
    language: "kotlin",
    content: `package com.example.service

import com.example.data.Session
import com.example.data.User
import com.example.repository.SessionRepository
import com.example.repository.UserRepository
import java.security.MessageDigest
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import java.util.UUID

/**
 * Encapsulates authentication, registration, session management, and validation logic.
 */
class AuthService(
    private val userRepository: UserRepository,
    private val sessionRepository: SessionRepository
) {

    /**
     * Registers a new user. Hash password before storing for security.
     */
    fun register(username: String, password: String): User? {
        if (username.isBlank() || password.length < 4) {
            return null // Standard basic validation
        }
        val hashedPassword = hashPassword(password)
        val newUser = User(username = username, passwordHash = hashedPassword)
        val success = userRepository.save(newUser)
        return if (success) newUser else null
    }

    /**
     * Authenticates existing user and issues an authorization token.
     */
    fun login(username: String, password: String): String? {
        val user = userRepository.findByUsername(username) ?: return null
        val hashedInput = hashPassword(password)
        if (user.passwordHash != hashedInput) {
            return null
        }
        // Save and issue session token
        val token = UUID.randomUUID().toString().replace("-", "")
        val session = Session(
            token = token,
            username = user.username,
            createdAt = LocalDateTime.now().format(DateTimeFormatter.ISO_LOCAL_DATE_TIME)
        )
        sessionRepository.save(session)
        return token
    }

    /**
     * Validates an active token, returning session context if valid.
     */
    fun validateToken(token: String): Session? {
        return sessionRepository.findByToken(token)
    }

    /**
     * Destroy session on logout.
     */
    fun logout(token: String) {
        sessionRepository.deleteByToken(token)
    }

    private fun hashPassword(password: String): String {
        val bytes = MessageDigest.getInstance("SHA-256").digest(password.toByteArray())
        return bytes.joinToString("") { "%02x".format(it) }
    }
}`
  },
  {
    name: "MessageService.kt",
    path: "src/main/kotlin/com/example/service/MessageService.kt",
    language: "kotlin",
    content: `package com.example.service

import com.example.data.Message
import com.example.repository.MessageRepository

/**
 * Handles validation of incoming message creations, filtering of lists,
 * and permission checks (e.g. verifying actions match creators).
 */
class MessageService(
    private val messageRepository: MessageRepository
) {

    fun listAllMessages(): List<Message> {
        return messageRepository.getAll()
    }

    fun findMessageById(id: Int): Message? {
        return messageRepository.findById(id)
    }

    fun createMessage(text: String, author: String): Message? {
        if (text.isBlank()) return null
        return messageRepository.save(text, author)
    }

    /**
     * Attempts to delete a message if requested by its author.
     * @return 0 for success, 404 if message not found, 403 if unauthorized.
     */
    fun deleteMessage(id: Int, requestedBy: String): Int {
        val msg = messageRepository.findById(id) ?: return 404
        if (!msg.author.equals(requestedBy, ignoreCase = true)) {
            return 403 // Forbidden
        }
        val success = messageRepository.delete(id)
        return if (success) 200 else 500
    }
}`
  },
  {
    name: "Router.kt",
    path: "src/main/kotlin/com/example/controller/Router.kt",
    language: "kotlin",
    content: `package com.example.controller

import com.example.server.HttpRequest
import com.example.server.HttpResponse
import com.example.server.Logger
import com.example.service.AuthService
import com.example.service.MessageService
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

@Serializable
private data class RegisterRequest(val username: String? = null, val password: String? = null)

@Serializable
private data class MessageCreateRequest(val text: String? = null)

@Serializable
private data class LoginResponse(val token: String)

/**
 * Controller-router that processes incoming HttpRequests, invokes Services,
 * determines correct response states, and updates server logs.
 */
class Router(
    private val authService: AuthService,
    private val messageService: MessageService,
    private val logger: Logger
) {
    private val json = Json { ignoreUnknownKeys = true; prettyPrint = true }

    fun route(request: HttpRequest): HttpResponse {
        val method = request.method
        val path = request.path

        if (method == "OPTIONS") {
            return HttpResponse(200, "OK", "application/json", "")
        }

        // Helper to extract bearer token from headers
        val token = extractToken(request.headers)
        val session = token?.let { authService.validateToken(it) }
        val currentUser = session?.username

        // Log request
        logger.log(method, path, currentUser)

        return try {
            when {
                // 1. POST /register
                method == "POST" && path == "/register" -> handleRegister(request)

                // 2. POST /login
                method == "POST" && path == "/login" -> handleLogin(request)

                // 3. GET /messages
                method == "GET" && path == "/messages" -> handleGetMessages()

                // 4. POST /messages
                method == "POST" && path == "/messages" -> {
                    if (currentUser == null) {
                        HttpResponse(401, "Unauthorized", "application/json", "{\\"error\\": \\"Authentication token required\\"}")
                    } else {
                        handleCreateMessage(request, currentUser)
                    }
                }

                // 5. DELETE /messages/{id}
                method == "DELETE" && path.startsWith("/messages/") -> {
                    val idStr = path.substringAfter("/messages/")
                    val id = idStr.toIntOrNull()
                    if (id == null) {
                        HttpResponse(400, "Bad Request", "application/json", "{\\"error\\": \\"Invalid message ID format\\"}")
                    } else if (currentUser == null) {
                        HttpResponse(401, "Unauthorized", "application/json", "{\\"error\\": \\"Authentication token required\\"}")
                    } else {
                        handleDeleteMessage(id, currentUser)
                    }
                }

                else -> HttpResponse(404, "Not Found", "application/json", "{\\"error\\": \\"API endpoint not found\\"}")
            }
        } catch (e: Exception) {
            HttpResponse(500, "Internal Server Error", "application/json", "{\\"error\\": \\"\${e.localizedMessage ?: "Unknown server error"}\\"}")
        }
    }

    private fun handleRegister(request: HttpRequest): HttpResponse {
        val body = try {
            json.decodeFromString<RegisterRequest>(request.body)
        } catch (e: Exception) {
            return HttpResponse(400, "Bad Request", "application/json", "{\\"error\\": \\"Invalid JSON body style\\"}")
        }

        val username = body.username
        val password = body.password
        if (username.isNullOrBlank() || password.isNullOrBlank()) {
            return HttpResponse(400, "Bad Request", "application/json", "{\\"error\\": \\"Username and password are required\\"}")
        }

        val user = authService.register(username, password)
        return if (user != null) {
            HttpResponse(201, "Created", "application/json", "{\\"success\\": true, \\"message\\": \\"User registered successfully!\\"}")
        } else {
            HttpResponse(400, "Bad Request", "application/json", "{\\"error\\": \\"User already exists or inputs invalid\\"}")
        }
    }

    private fun handleLogin(request: HttpRequest): HttpResponse {
        val body = try {
            json.decodeFromString<RegisterRequest>(request.body)
        } catch (e: Exception) {
            return HttpResponse(400, "Bad Request", "application/json", "{\\"error\\": \\"Invalid JSON body style\\"}")
        }

        val username = body.username
        val password = body.password
        if (username.isNullOrBlank() || password.isNullOrBlank()) {
            return HttpResponse(400, "Bad Request", "application/json", "{\\"error\\": \\"Username and password are required\\"}")
        }

        val token = authService.login(username, password)
        return if (token != null) {
            val responseBody = json.encodeToString(LoginResponse(token))
            HttpResponse(200, "OK", "application/json", responseBody)
        } else {
            HttpResponse(401, "Unauthorized", "application/json", "{\\"error\\": \\"Invalid username or password credentials\\"}")
        }
    }

    private fun handleGetMessages(): HttpResponse {
        val messages = messageService.listAllMessages()
        val responseBody = json.encodeToString(messages)
        return HttpResponse(200, "OK", "application/json", responseBody)
    }

    private fun handleCreateMessage(request: HttpRequest, author: String): HttpResponse {
        val body = try {
            json.decodeFromString<MessageCreateRequest>(request.body)
        } catch (e: Exception) {
            return HttpResponse(400, "Bad Request", "application/json", "{\\"error\\": \\"Invalid message JSON format\\"}")
        }

        val text = body.text
        if (text.isNullOrBlank()) {
            return HttpResponse(400, "Bad Request", "application/json", "{\\"error\\": \\"Message text cannot be blank\\"}")
        }

        val message = messageService.createMessage(text, author)
        return if (message != null) {
            HttpResponse(201, "Created", "application/json", json.encodeToString(message))
        } else {
            HttpResponse(500, "Internal Server Error", "application/json", "{\\"error\\": \\"Could not write message to file persistence\\"}")
        }
    }

    private fun handleDeleteMessage(id: Int, requestedBy: String): HttpResponse {
        val result = messageService.deleteMessage(id, requestedBy)
        return when (result) {
            200 -> HttpResponse(200, "OK", "application/json", "{\\"success\\": true, \\"message\\": \\"Message deleted successfully\\"}")
            404 -> HttpResponse(404, "Not Found", "application/json", "{\\"error\\": \\"Message not found with ID: \${id}\\"}")
            403 -> HttpResponse(403, "Forbidden", "application/json", "{\\"error\\": \\"You are not permitted to delete messages authored by other users\\"}")
            else -> HttpResponse(500, "Internal Server Error", "application/json", "{\\"error\\": \\"Server error deleting message\\"}")
        }
    }

    private fun extractToken(headers: Map<String, String>): String? {
        val authHeader = headers["authorization"] ?: return null
        if (authHeader.startsWith("Bearer ", ignoreCase = true)) {
            return authHeader.substring(7).trim()
        }
        return null
    }
}`
  },
  {
    name: "HttpParser.kt",
    path: "src/main/kotlin/com/example/server/HttpParser.kt",
    language: "kotlin",
    content: `package com.example.server

import java.io.BufferedReader
import java.io.InputStream
import java.io.InputStreamReader

class HttpRequest(
    val method: String,
    val path: String,
    val headers: Map<String, String>,
    val body: String
)

/**
 * Manually parses an HTTP request from an active Socket InputStream.
 */
object HttpParser {

    fun parse(inputStream: InputStream): HttpRequest? {
        val reader = BufferedReader(InputStreamReader(inputStream, Charsets.UTF_8))
        
        // 1. Parse Request Line (e.g. "POST /register HTTP/1.1")
        val requestLine = reader.readLine() ?: return null
        if (requestLine.isBlank()) return null
        
        val parts = requestLine.split(" ")
        if (parts.size < 2) return null
        val method = parts[0].uppercase()
        val path = parts[1]
        
        // 2. Parse Headers
        val headers = mutableMapOf<String, String>()
        var line: String?
        while (true) {
            line = reader.readLine()
            if (line == null || line.isEmpty()) break
            val colonIndex = line.indexOf(':')
            if (colonIndex != -1) {
                val key = line.substring(0, colonIndex).trim().lowercase()
                val value = line.substring(colonIndex + 1).trim()
                headers[key] = value
            }
        }
        
        // 3. Parse Body if Content-Length is present
        var body = ""
        val contentLengthStr = headers["content-length"]
        if (contentLengthStr != null) {
            try {
                val contentLength = contentLengthStr.toInt()
                if (contentLength > 0) {
                    val buffer = CharArray(contentLength)
                    var totalRead = 0
                    while (totalRead < contentLength) {
                        val read = reader.read(buffer, totalRead, contentLength - totalRead)
                        if (read == -1) break
                        totalRead += read
                    }
                    body = String(buffer, 0, totalRead)
                }
            } catch (e: NumberFormatException) {
                // Ignore invalid content-length
            }
        }
        
        return HttpRequest(method, path, headers, body)
    }
}`
  },
  {
    name: "HttpWriter.kt",
    path: "src/main/kotlin/com/example/server/HttpWriter.kt",
    language: "kotlin",
    content: `package com.example.server

import java.io.OutputStream
import java.io.PrintWriter

class HttpResponse(
    val status: Int,
    val statusText: String,
    val contentType: String = "application/json",
    val body: String = ""
)

/**
 * Static generator to output correct HTTP responses back to TCP socket stream.
 */
object HttpWriter {

    fun write(outputStream: OutputStream, response: HttpResponse) {
        val writer = PrintWriter(outputStream, false, Charsets.UTF_8)
        
        // 1. Output HTTP Status Line
        writer.print("HTTP/1.1 \${response.status} \${response.statusText}\\r\\n")
        
        // 2. Output Headers
        writer.print("Content-Type: \${response.contentType}\\r\\n")
        val bodyBytes = response.body.toByteArray(Charsets.UTF_8)
        writer.print("Content-Length: \${bodyBytes.size}\\r\\n")
        writer.print("Connection: close\\r\\n")
        writer.print("Access-Control-Allow-Origin: *\\r\\n")
        writer.print("Access-Control-Allow-Methods: GET, POST, DELETE, OPTIONS\\r\\n")
        writer.print("Access-Control-Allow-Headers: Content-Type, Authorization\\r\\n")
        writer.print("\\r\\n") // Blank line separating headers and payload
        
        writer.flush()
        
        // 3. Write raw body bytes directly so we avoid encoding issues
        if (bodyBytes.isNotEmpty()) {
            outputStream.write(bodyBytes)
        }
        outputStream.flush()
    }
}`
  },
  {
    name: "Logger.kt",
    path: "src/main/kotlin/com/example/server/Logger.kt",
    language: "kotlin",
    content: `package com.example.server

import java.io.File
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter

/**
 * Handles thread-friendly server logging inside a single text file.
 * Format match: YYYY-MM-DDTHH:mm:ss METHOD PATH USER
 */
class Logger(private val logFile: File) {
    private val lock = Any()
    private val formatter = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss")

    init {
        synchronized(lock) {
            if (!logFile.exists()) {
                logFile.parentFile?.mkdirs()
                logFile.writeText("")
            }
        }
    }

    fun log(method: String, path: String, user: String?) {
        val timestamp = LocalDateTime.now().format(formatter)
        val userField = user ?: "guest"
        val logLine = "$timestamp $method $path $userField\\n"
        
        synchronized(lock) {
            logFile.appendText(logLine)
            print("[LOG] $logLine") // Printed back to console out
        }
    }
}`
  },
  {
    name: "TcpServer.kt",
    path: "src/main/kotlin/com/example/server/TcpServer.kt",
    language: "kotlin",
    content: `package com.example.server

import com.example.controller.Router
import java.net.ServerSocket
import java.net.Socket
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * A custom TCP-based HTTP Server built from scratch using pure Java/Kotlin ServerSocket.
 * Uses a Thread Pool (ExecutorService) to handle multiple clients concurrently (basic multithreading).
 */
class TcpServer(
    private val port: Int,
    private val router: Router
) {
    private var serverSocket: ServerSocket? = null
    private val threadPool: ExecutorService = Executors.newFixedThreadPool(16) // Concurrency bounds
    @Volatile private var isRunning = false

    fun start() {
        isRunning = true
        serverSocket = ServerSocket(port)
        println("[SERVER] Custom TCP Server started on port \$port...")

        threadPool.execute {
            while (isRunning) {
                try {
                    val clientSocket = serverSocket?.accept() ?: break
                    threadPool.submit {
                        handleClient(clientSocket)
                    }
                } catch (e: Exception) {
                    if (isRunning) {
                        println("[SERVER] Socket accepting exception: \${e.message}")
                    }
                }
            }
        }
    }

    fun stop() {
        isRunning = false
        try {
            serverSocket?.close()
        } catch (e: Exception) {
            // Ignore
        }
        threadPool.shutdownNow()
        println("[SERVER] Custom TCP Server offline.")
    }

    private fun handleClient(socket: Socket) {
        socket.use { s ->
            s.soTimeout = 5000 
            try {
                val input = s.getInputStream()
                val output = s.getOutputStream()
                
                val request = HttpParser.parse(input)
                
                if (request != null) {
                    val response = router.route(request)
                    HttpWriter.write(output, response)
                } else {
                    val badRequestResponse = HttpResponse(
                        status = 400,
                        statusText = "Bad Request",
                        body = "{\\"error\\": \\"Failed to parse standard HTTP request format\\"}"
                    )
                    HttpWriter.write(output, badRequestResponse)
                }
            } catch (e: Exception) {
                println("[SERVER] Error processing socket thread \${Thread.currentThread().id}: \${e.message}")
            }
        }
    }
}`
  },
  {
    name: "build.gradle.kts",
    path: "kotlin-backend/build.gradle.kts",
    language: "kotlin",
    content: `plugins {
    kotlin("jvm") version "1.9.22"
    kotlin("plugin.serialization") version "1.9.22"
}

group = "com.example"
version = "1.0-SNAPSHOT"

repositories {
    mavenCentral()
}

dependencies {
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.6.0")
    testImplementation(kotlin("test"))
}

tasks.test {
    useJUnitPlatform()
}

kotlin {
    jvmToolchain(17)
}`
  }
];
