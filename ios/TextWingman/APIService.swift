import Foundation
#if canImport(UIKit)
import UIKit
#endif
#if canImport(AppKit)
import AppKit
#endif

actor APIService {
    static let shared = APIService()
    
    private let baseURL = "https://textwingman.app"
    private let session: URLSession
    
    private var isDemoMode: Bool {
        ProcessInfo.processInfo.environment["DEMO_MODE"] == "1" ||
        UserDefaults.standard.bool(forKey: "demo_mode")
    }
    
    private init() {
        let config = URLSessionConfiguration.default
        config.timeoutIntervalForRequest = 25
        config.timeoutIntervalForResource = 30
        self.session = URLSession(configuration: config)
    }
    
    // MARK: - Auth Header
    
    private func authHeaders() async -> [String: String] {
        var headers: [String: String] = [
            "Content-Type": "application/json"
        ]
        
        // Add Bearer token if authenticated
        if let token = await MainActor.run(body: { AuthManager.shared.accessToken }) {
            headers["Authorization"] = "Bearer \(token)"
        }
        
        return headers
    }
    
    // MARK: - Generate Replies
    
    func generateReplies(
        message: String,
        context: RelationshipContext
    ) async throws -> [GeneratedReply] {
        if isDemoMode {
            return try await generateDemoReplies(message: message, context: context)
        }
        
        let url = URL(string: "\(baseURL)/api/generate")!
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        
        let headers = await authHeaders()
        for (key, value) in headers {
            request.setValue(value, forHTTPHeaderField: key)
        }
        
        let body: [String: Any] = [
            "message": message,
            "context": context.rawValue
        ]
        request.httpBody = try JSONSerialization.data(withJSONObject: body)
        
        let (data, response) = try await session.data(for: request)
        
        guard let httpResponse = response as? HTTPURLResponse else {
            throw APIError.invalidResponse
        }
        
        switch httpResponse.statusCode {
        case 200:
            let decoded = try JSONDecoder().decode(GenerateResponse.self, from: data)
            
            // Update usage after successful generation
            Task { @MainActor in
                UsageManager.shared.decrementLocal()
                await UsageManager.shared.fetchUsage()
            }
            
            return decoded.replies.compactMap { replyData in
                guard let tone = ReplyTone(rawValue: replyData.tone) else { return nil }
                return GeneratedReply(tone: tone, text: replyData.text)
            }
        case 401:
            throw APIError.authenticationRequired
        case 429:
            // Parse the error message for more details
            if let errorData = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
               let errorMessage = errorData["error"] as? String {
                throw APIError.limitReached(errorMessage)
            }
            throw APIError.limitReached("You've used your 3 free replies. Try again in 24 hours or upgrade to Pro.")
        default:
            if let errorData = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
               let errorMessage = errorData["error"] as? String {
                throw APIError.serverError(errorMessage)
            }
            throw APIError.serverError("Failed to generate replies")
        }
    }
    
    // MARK: - Extract Text from Image
    
    #if canImport(UIKit)
    func extractText(from image: UIImage) async throws -> ExtractTextResult {
        if isDemoMode {
            try await Task.sleep(nanoseconds: 800_000_000)
            return ExtractTextResult(
                text: "Them: hey what are you up to tonight?\nYou: nothing much, why?\nThem: wanna grab dinner?",
                relationship: "crush",
                platform: "imessage"
            )
        }
        
        // Resize image to max 1400px edge at 0.7 JPEG quality
        let resizedImage = resizeImage(image, maxEdge: 1400)
        guard let imageData = resizedImage.jpegData(compressionQuality: 0.7) else {
            throw APIError.invalidImage
        }
        
        return try await extractTextFromData(imageData)
    }
    
    private func resizeImage(_ image: UIImage, maxEdge: CGFloat) -> UIImage {
        let size = image.size
        let maxDimension = max(size.width, size.height)
        
        guard maxDimension > maxEdge else { return image }
        
        let scale = maxEdge / maxDimension
        let newSize = CGSize(width: size.width * scale, height: size.height * scale)
        
        let renderer = UIGraphicsImageRenderer(size: newSize)
        return renderer.image { _ in
            image.draw(in: CGRect(origin: .zero, size: newSize))
        }
    }
    #endif
    
    #if canImport(AppKit)
    func extractText(from image: NSImage) async throws -> ExtractTextResult {
        if isDemoMode {
            try await Task.sleep(nanoseconds: 800_000_000)
            return ExtractTextResult(
                text: "Them: hey what are you up to tonight?\nYou: nothing much, why?\nThem: wanna grab dinner?",
                relationship: "crush",
                platform: "imessage"
            )
        }
        
        // Resize image to max 1400px edge at 0.7 JPEG quality
        let resizedImage = resizeImage(image, maxEdge: 1400)
        guard let cgImage = resizedImage.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
            throw APIError.invalidImage
        }
        
        let bitmapRep = NSBitmapImageRep(cgImage: cgImage)
        guard let imageData = bitmapRep.representation(using: .jpeg, properties: [.compressionFactor: 0.7]) else {
            throw APIError.invalidImage
        }
        
        return try await extractTextFromData(imageData)
    }
    
    private func resizeImage(_ image: NSImage, maxEdge: CGFloat) -> NSImage {
        let size = image.size
        let maxDimension = max(size.width, size.height)
        
        guard maxDimension > maxEdge else { return image }
        
        let scale = maxEdge / maxDimension
        let newSize = CGSize(width: size.width * scale, height: size.height * scale)
        
        let newImage = NSImage(size: newSize)
        newImage.lockFocus()
        image.draw(in: CGRect(origin: .zero, size: newSize),
                   from: CGRect(origin: .zero, size: size),
                   operation: .copy,
                   fraction: 1.0)
        newImage.unlockFocus()
        
        return newImage
    }
    #endif
    
    private func extractTextFromData(_ imageData: Data) async throws -> ExtractTextResult {
        let base64String = "data:image/jpeg;base64,\(imageData.base64EncodedString())"
        
        let url = URL(string: "\(baseURL)/api/extract-text")!
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        
        let headers = await authHeaders()
        for (key, value) in headers {
            request.setValue(value, forHTTPHeaderField: key)
        }
        
        let body: [String: Any] = ["image": base64String]
        request.httpBody = try JSONSerialization.data(withJSONObject: body)
        
        let (data, response) = try await session.data(for: request)
        
        guard let httpResponse = response as? HTTPURLResponse else {
            throw APIError.invalidResponse
        }
        
        // Surface actual server errors
        if httpResponse.statusCode != 200 {
            if let errorData = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
               let errorMessage = errorData["error"] as? String {
                throw APIError.serverError(errorMessage)
            }
            throw APIError.invalidResponse
        }
        
        let decoded = try JSONDecoder().decode(ExtractTextResponse.self, from: data)
        
        if let error = decoded.error {
            throw APIError.serverError(error)
        }
        
        guard let extractedText = decoded.extractedText ?? decoded.fullConversation ?? decoded.lastReceived else {
            throw APIError.noTextFound
        }
        
        return ExtractTextResult(
            text: extractedText,
            relationship: decoded.relationship,
            platform: decoded.platform
        )
    }
    
    // MARK: - Demo Replies
    
    private func generateDemoReplies(
        message: String,
        context: RelationshipContext
    ) async throws -> [GeneratedReply] {
        try await Task.sleep(nanoseconds: 1_200_000_000)
        
        let lowercased = message.lowercased()
        
        if let match = DemoReply.examples.first(where: { 
            lowercased.contains($0.message.lowercased()) 
        }) {
            return match.replies
        }
        
        return [
            GeneratedReply(tone: .shorter, text: "sounds good"),
            GeneratedReply(tone: .spicier, text: "i'm intrigued, tell me more"),
            GeneratedReply(tone: .softer, text: "that's really thoughtful, thank you")
        ]
    }
}

// MARK: - Models

struct ExtractTextResult {
    let text: String
    let relationship: String?
    let platform: String?
}

enum APIError: LocalizedError, Equatable {
    case invalidResponse
    case authenticationRequired
    case limitReached(String)
    case serverError(String)
    case invalidImage
    case noTextFound
    
    var errorDescription: String? {
        switch self {
        case .invalidResponse:
            return "Invalid response from server"
        case .authenticationRequired:
            return "Please sign in to continue"
        case .limitReached(let message):
            return message
        case .serverError(let message):
            return message
        case .invalidImage:
            return "Could not process the image"
        case .noTextFound:
            return "Could not find text in the screenshot. Try a clearer crop or paste the text instead."
        }
    }
    
    static func == (lhs: APIError, rhs: APIError) -> Bool {
        switch (lhs, rhs) {
        case (.invalidResponse, .invalidResponse),
             (.authenticationRequired, .authenticationRequired),
             (.invalidImage, .invalidImage),
             (.noTextFound, .noTextFound):
            return true
        case (.limitReached(let lhsMsg), .limitReached(let rhsMsg)):
            return lhsMsg == rhsMsg
        case (.serverError(let lhsMsg), .serverError(let rhsMsg)):
            return lhsMsg == rhsMsg
        default:
            return false
        }
    }
}
