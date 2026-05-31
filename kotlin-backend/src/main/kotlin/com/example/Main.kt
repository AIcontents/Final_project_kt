package com.example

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
}
