package com.example.controller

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

        // Options call for CORS handling (helpful for client interaction)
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
                        HttpResponse(401, "Unauthorized", "application/json", "{\"error\": \"Authentication token required\"}")
                    } else {
                        handleCreateMessage(request, currentUser)
                    }
                }

                // 5. DELETE /messages/{id}
                method == "DELETE" && path.startsWith("/messages/") -> {
                    val idStr = path.substringAfter("/messages/")
                    val id = idStr.toIntOrNull()
                    if (id == null) {
                        HttpResponse(400, "Bad Request", "application/json", "{\"error\": \"Invalid message ID format\"}")
                    } else if (currentUser == null) {
                        HttpResponse(401, "Unauthorized", "application/json", "{\"error\": \"Authentication token required\"}")
                    } else {
                        handleDeleteMessage(id, currentUser)
                    }
                }

                // Fallback 404
                else -> HttpResponse(404, "Not Found", "application/json", "{\"error\": \"API endpoint not found\"}")
            }
        } catch (e: Exception) {
            HttpResponse(500, "Internal Server Error", "application/json", "{\"error\": \"${e.localizedMessage ?: "Unknown server error"}\"}")
        }
    }

    private fun handleRegister(request: HttpRequest): HttpResponse {
        val body = try {
            json.decodeFromString<RegisterRequest>(request.body)
        } catch (e: Exception) {
            return HttpResponse(400, "Bad Request", "application/json", "{\"error\": \"Invalid JSON body style\"}")
        }

        val username = body.username
        val password = body.password
        if (username.isNullOrBlank() || password.isNullOrBlank()) {
            return HttpResponse(400, "Bad Request", "application/json", "{\"error\": \"Username and password are required\"}")
        }

        val user = authService.register(username, password)
        return if (user != null) {
            HttpResponse(201, "Created", "application/json", "{\"success\": true, \"message\": \"User registered successfully!\"}")
        } else {
            HttpResponse(400, "Bad Request", "application/json", "{\"error\": \"User already exists or inputs invalid\"}")
        }
    }

    private fun handleLogin(request: HttpRequest): HttpResponse {
        val body = try {
            json.decodeFromString<RegisterRequest>(request.body)
        } catch (e: Exception) {
            return HttpResponse(400, "Bad Request", "application/json", "{\"error\": \"Invalid JSON body style\"}")
        }

        val username = body.username
        val password = body.password
        if (username.isNullOrBlank() || password.isNullOrBlank()) {
            return HttpResponse(400, "Bad Request", "application/json", "{\"error\": \"Username and password are required\"}")
        }

        val token = authService.login(username, password)
        return if (token != null) {
            val responseBody = json.encodeToString(LoginResponse(token))
            HttpResponse(200, "OK", "application/json", responseBody)
        } else {
            HttpResponse(401, "Unauthorized", "application/json", "{\"error\": \"Invalid username or password credentials\"}")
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
            return HttpResponse(400, "Bad Request", "application/json", "{\"error\": \"Invalid message JSON format\"}")
        }

        val text = body.text
        if (text.isNullOrBlank()) {
            return HttpResponse(400, "Bad Request", "application/json", "{\"error\": \"Message text cannot be blank\"}")
        }

        val message = messageService.createMessage(text, author)
        return if (message != null) {
            HttpResponse(201, "Created", "application/json", json.encodeToString(message))
        } else {
            HttpResponse(500, "Internal Server Error", "application/json", "{\"error\": \"Could not write message to file persistence\"}")
        }
    }

    private fun handleDeleteMessage(id: Int, requestedBy: String): HttpResponse {
        val result = messageService.deleteMessage(id, requestedBy)
        return when (result) {
            200 -> HttpResponse(200, "OK", "application/json", "{\"success\": true, \"message\": \"Message deleted successfully\"}")
            404 -> HttpResponse(404, "Not Found", "application/json", "{\"error\": \"Message not found with ID: $id\"}")
            403 -> HttpResponse(403, "Forbidden", "application/json", "{\"error\": \"You are not permitted to delete messages authored by other users\"}")
            else -> HttpResponse(500, "Internal Server Error", "application/json", "{\"error\": \"Server error deleting message\"}")
        }
    }

    private fun extractToken(headers: Map<String, String>): String? {
        val authHeader = headers["authorization"] ?: return null
        if (authHeader.startsWith("Bearer ", ignoreCase = true)) {
            return authHeader.substring(7).trim()
        }
        return null
    }
}
