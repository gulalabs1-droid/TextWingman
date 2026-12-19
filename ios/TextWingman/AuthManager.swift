import Foundation
import AuthenticationServices
import Security

/// Manages authentication state and Keychain persistence
@MainActor
final class AuthManager: ObservableObject {
    static let shared = AuthManager()
    
    @Published var isAuthenticated = false
    @Published var user: AuthUser?
    @Published var isLoading = false
    @Published var error: String?
    
    private let baseURL = "https://textwingman.app"
    private let supabaseURL: String
    private let supabaseAnonKey: String
    
    private init() {
        // Read from Info.plist or use defaults
        self.supabaseURL = Bundle.main.object(forInfoDictionaryKey: "SUPABASE_URL") as? String 
            ?? "https://textwingman.supabase.co"
        self.supabaseAnonKey = Bundle.main.object(forInfoDictionaryKey: "SUPABASE_ANON_KEY") as? String 
            ?? ""
        
        // Restore session from Keychain on init
        Task {
            await restoreSession()
        }
    }
    
    var accessToken: String? {
        KeychainHelper.load(key: "access_token")
    }
    
    var refreshToken: String? {
        KeychainHelper.load(key: "refresh_token")
    }
    
    // MARK: - Email + Password
    
    func signInWithEmail(email: String, password: String) async throws {
        isLoading = true
        error = nil
        defer { isLoading = false }
        
        let url = URL(string: "\(supabaseURL)/auth/v1/token?grant_type=password")!
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(supabaseAnonKey, forHTTPHeaderField: "apikey")
        
        let body: [String: Any] = [
            "email": email,
            "password": password
        ]
        request.httpBody = try JSONSerialization.data(withJSONObject: body)
        
        let (data, response) = try await URLSession.shared.data(for: request)
        
        guard let httpResponse = response as? HTTPURLResponse else {
            throw AuthError.invalidResponse
        }
        
        if httpResponse.statusCode == 200 {
            let authResponse = try JSONDecoder().decode(AuthResponse.self, from: data)
            await saveSession(authResponse)
        } else {
            let errorResponse = try? JSONDecoder().decode(AuthErrorResponse.self, from: data)
            throw AuthError.serverError(errorResponse?.errorDescription ?? errorResponse?.message ?? "Sign in failed")
        }
    }
    
    func signUpWithEmail(email: String, password: String) async throws {
        isLoading = true
        error = nil
        defer { isLoading = false }
        
        let url = URL(string: "\(supabaseURL)/auth/v1/signup")!
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(supabaseAnonKey, forHTTPHeaderField: "apikey")
        
        let body: [String: Any] = [
            "email": email,
            "password": password
        ]
        request.httpBody = try JSONSerialization.data(withJSONObject: body)
        
        let (data, response) = try await URLSession.shared.data(for: request)
        
        guard let httpResponse = response as? HTTPURLResponse else {
            throw AuthError.invalidResponse
        }
        
        if httpResponse.statusCode == 200 {
            let authResponse = try JSONDecoder().decode(AuthResponse.self, from: data)
            if authResponse.accessToken != nil {
                await saveSession(authResponse)
            } else {
                // Email confirmation required
                throw AuthError.confirmationRequired
            }
        } else {
            let errorResponse = try? JSONDecoder().decode(AuthErrorResponse.self, from: data)
            throw AuthError.serverError(errorResponse?.errorDescription ?? errorResponse?.message ?? "Sign up failed")
        }
    }
    
    // MARK: - Email OTP (Magic Link)
    
    func sendOTP(email: String) async throws {
        isLoading = true
        error = nil
        defer { isLoading = false }
        
        let url = URL(string: "\(supabaseURL)/auth/v1/otp")!
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(supabaseAnonKey, forHTTPHeaderField: "apikey")
        
        let body: [String: Any] = [
            "email": email,
            "create_user": true
        ]
        request.httpBody = try JSONSerialization.data(withJSONObject: body)
        
        let (_, response) = try await URLSession.shared.data(for: request)
        
        guard let httpResponse = response as? HTTPURLResponse,
              httpResponse.statusCode == 200 else {
            throw AuthError.serverError("Failed to send verification code")
        }
    }
    
    func verifyOTP(email: String, token: String) async throws {
        isLoading = true
        error = nil
        defer { isLoading = false }
        
        let url = URL(string: "\(supabaseURL)/auth/v1/verify")!
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(supabaseAnonKey, forHTTPHeaderField: "apikey")
        
        let body: [String: Any] = [
            "email": email,
            "token": token,
            "type": "email"
        ]
        request.httpBody = try JSONSerialization.data(withJSONObject: body)
        
        let (data, response) = try await URLSession.shared.data(for: request)
        
        guard let httpResponse = response as? HTTPURLResponse else {
            throw AuthError.invalidResponse
        }
        
        if httpResponse.statusCode == 200 {
            let authResponse = try JSONDecoder().decode(AuthResponse.self, from: data)
            await saveSession(authResponse)
        } else {
            let errorResponse = try? JSONDecoder().decode(AuthErrorResponse.self, from: data)
            throw AuthError.serverError(errorResponse?.errorDescription ?? errorResponse?.message ?? "Invalid code")
        }
    }
    
    // MARK: - Sign in with Apple
    
    func signInWithApple(credential: ASAuthorizationAppleIDCredential) async throws {
        isLoading = true
        error = nil
        defer { isLoading = false }
        
        guard let identityToken = credential.identityToken,
              let tokenString = String(data: identityToken, encoding: .utf8) else {
            throw AuthError.invalidCredential
        }
        
        let url = URL(string: "\(supabaseURL)/auth/v1/token?grant_type=id_token")!
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(supabaseAnonKey, forHTTPHeaderField: "apikey")
        
        var body: [String: Any] = [
            "provider": "apple",
            "id_token": tokenString
        ]
        
        // Include user info if this is a first sign-in
        if let email = credential.email {
            body["email"] = email
        }
        if let fullName = credential.fullName {
            let name = [fullName.givenName, fullName.familyName]
                .compactMap { $0 }
                .joined(separator: " ")
            if !name.isEmpty {
                body["options"] = ["data": ["full_name": name]]
            }
        }
        
        request.httpBody = try JSONSerialization.data(withJSONObject: body)
        
        let (data, response) = try await URLSession.shared.data(for: request)
        
        guard let httpResponse = response as? HTTPURLResponse else {
            throw AuthError.invalidResponse
        }
        
        if httpResponse.statusCode == 200 {
            let authResponse = try JSONDecoder().decode(AuthResponse.self, from: data)
            await saveSession(authResponse)
        } else {
            let errorResponse = try? JSONDecoder().decode(AuthErrorResponse.self, from: data)
            throw AuthError.serverError(errorResponse?.errorDescription ?? errorResponse?.message ?? "Apple sign in failed")
        }
    }
    
    // MARK: - Session Management
    
    func signOut() {
        KeychainHelper.delete(key: "access_token")
        KeychainHelper.delete(key: "refresh_token")
        KeychainHelper.delete(key: "user_id")
        KeychainHelper.delete(key: "user_email")
        
        isAuthenticated = false
        user = nil
    }
    
    private func saveSession(_ response: AuthResponse) async {
        if let accessToken = response.accessToken {
            KeychainHelper.save(key: "access_token", value: accessToken)
        }
        if let refreshToken = response.refreshToken {
            KeychainHelper.save(key: "refresh_token", value: refreshToken)
        }
        if let user = response.user {
            if let userId = user.id {
                KeychainHelper.save(key: "user_id", value: userId)
            }
            if let email = user.email {
                KeychainHelper.save(key: "user_email", value: email)
            }
            self.user = AuthUser(id: user.id, email: user.email)
        }
        isAuthenticated = true
    }
    
    private func restoreSession() async {
        guard let accessToken = KeychainHelper.load(key: "access_token") else {
            return
        }
        
        // Verify token is still valid
        let url = URL(string: "\(supabaseURL)/auth/v1/user")!
        var request = URLRequest(url: url)
        request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        request.setValue(supabaseAnonKey, forHTTPHeaderField: "apikey")
        
        do {
            let (data, response) = try await URLSession.shared.data(for: request)
            guard let httpResponse = response as? HTTPURLResponse,
                  httpResponse.statusCode == 200 else {
                // Token expired, try to refresh
                await refreshSession()
                return
            }
            
            let userResponse = try JSONDecoder().decode(UserResponse.self, from: data)
            user = AuthUser(id: userResponse.id, email: userResponse.email)
            isAuthenticated = true
        } catch {
            await refreshSession()
        }
    }
    
    private func refreshSession() async {
        guard let refreshToken = KeychainHelper.load(key: "refresh_token") else {
            signOut()
            return
        }
        
        let url = URL(string: "\(supabaseURL)/auth/v1/token?grant_type=refresh_token")!
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(supabaseAnonKey, forHTTPHeaderField: "apikey")
        
        let body: [String: Any] = ["refresh_token": refreshToken]
        request.httpBody = try? JSONSerialization.data(withJSONObject: body)
        
        do {
            let (data, response) = try await URLSession.shared.data(for: request)
            guard let httpResponse = response as? HTTPURLResponse,
                  httpResponse.statusCode == 200 else {
                signOut()
                return
            }
            
            let authResponse = try JSONDecoder().decode(AuthResponse.self, from: data)
            await saveSession(authResponse)
        } catch {
            signOut()
        }
    }
}

// MARK: - Models

struct AuthUser: Identifiable {
    let id: String?
    let email: String?
}

struct AuthResponse: Decodable {
    let accessToken: String?
    let refreshToken: String?
    let user: AuthResponseUser?
    
    enum CodingKeys: String, CodingKey {
        case accessToken = "access_token"
        case refreshToken = "refresh_token"
        case user
    }
}

struct AuthResponseUser: Decodable {
    let id: String?
    let email: String?
}

struct UserResponse: Decodable {
    let id: String?
    let email: String?
}

struct AuthErrorResponse: Decodable {
    let error: String?
    let errorDescription: String?
    let message: String?
    
    enum CodingKeys: String, CodingKey {
        case error
        case errorDescription = "error_description"
        case message
    }
}

enum AuthError: LocalizedError {
    case invalidResponse
    case invalidCredential
    case serverError(String)
    case confirmationRequired
    
    var errorDescription: String? {
        switch self {
        case .invalidResponse:
            return "Invalid response from server"
        case .invalidCredential:
            return "Invalid Apple credentials"
        case .serverError(let message):
            return message
        case .confirmationRequired:
            return "Check your email to confirm your account"
        }
    }
}

// MARK: - Keychain Helper

enum KeychainHelper {
    static func save(key: String, value: String) {
        guard let data = value.data(using: .utf8) else { return }
        
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "app.textwingman",
            kSecAttrAccount as String: key,
        ]
        
        SecItemDelete(query as CFDictionary)
        
        var addQuery = query
        addQuery[kSecValueData as String] = data
        addQuery[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
        
        SecItemAdd(addQuery as CFDictionary, nil)
    }
    
    static func load(key: String) -> String? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "app.textwingman",
            kSecAttrAccount as String: key,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne,
        ]
        
        var result: AnyObject?
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        
        guard status == errSecSuccess,
              let data = result as? Data,
              let string = String(data: data, encoding: .utf8) else {
            return nil
        }
        
        return string
    }
    
    static func delete(key: String) {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "app.textwingman",
            kSecAttrAccount as String: key,
        ]
        
        SecItemDelete(query as CFDictionary)
    }
}
