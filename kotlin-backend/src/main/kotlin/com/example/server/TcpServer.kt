package com.example.server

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
        println("[SERVER] Custom TCP Server started on port $port (waiting for human connections)...")

        // Main connection accepting loop
        threadPool.execute {
            while (isRunning) {
                try {
                    val clientSocket = serverSocket?.accept() ?: break
                    // Multi-thread handler: submit separate task for each connection
                    threadPool.submit {
                        handleClient(clientSocket)
                    }
                } catch (e: Exception) {
                    if (isRunning) {
                        println("[SERVER] Socket accepting exception: ${e.message}")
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
            // Sets timeout to prevent slow death of client socket leaks
            s.soTimeout = 5000 
            try {
                val input = s.getInputStream()
                val output = s.getOutputStream()
                
                // 1. Manually parse request from TCP client
                val request = HttpParser.parse(input)
                
                if (request != null) {
                    // 2. Perform Routing & Logic Execution
                    val response = router.route(request)
                    
                    // 3. Write HTTP Response back to Socket
                    HttpWriter.write(output, response)
                } else {
                    // Handshake or request malformed
                    val badRequestResponse = HttpResponse(
                        status = 400,
                        statusText = "Bad Request",
                        body = "{\"error\": \"Failed to parse standard HTTP request format\"}"
                    )
                    HttpWriter.write(output, badRequestResponse)
                }
            } catch (e: Exception) {
                println("[SERVER] Error processing socket thread ${Thread.currentThread().id}: ${e.message}")
            }
        }
    }
}
