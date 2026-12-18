import Foundation
import UIKit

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
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        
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
            return decoded.replies.compactMap { replyData in
                guard let tone = ReplyTone(rawValue: replyData.tone) else { return nil }
                return GeneratedReply(tone: tone, text: replyData.text)
            }
        case 401:
            throw APIError.authenticationRequired
        case 429:
            throw APIError.limitReached
        default:
            if let errorData = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
               let errorMessage = errorData["error"] as? String {
                throw APIError.serverError(errorMessage)
            }
            throw APIError.serverError("Failed to generate replies")
        }
    }
    
    func extractText(from image: UIImage) async throws -> String {
        if isDemoMode {
            try await Task.sleep(nanoseconds: 800_000_000)
            return "Them: hey what are you up to tonight?\nYou: nothing much, why?\nThem: wanna grab dinner?"
        }
        
        guard let imageData = image.jpegData(compressionQuality: 0.8) else {
            throw APIError.invalidImage
        }
        
        let base64String = "data:image/jpeg;base64,\(imageData.base64EncodedString())"
        
        let url = URL(string: "\(baseURL)/api/extract-text")!
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        
        let body: [String: Any] = ["image": base64String]
        request.httpBody = try JSONSerialization.data(withJSONObject: body)
        
        let (data, response) = try await session.data(for: request)
        
        guard let httpResponse = response as? HTTPURLResponse,
              httpResponse.statusCode == 200 else {
            throw APIError.invalidResponse
        }
        
        let decoded = try JSONDecoder().decode(ExtractTextResponse.self, from: data)
        
        if let error = decoded.error {
            throw APIError.serverError(error)
        }
        
        guard let extractedText = decoded.extractedText ?? decoded.fullConversation ?? decoded.lastReceived else {
            throw APIError.noTextFound
        }
        
        return extractedText
    }
    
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

enum APIError: LocalizedError {
    case invalidResponse
    case authenticationRequired
    case limitReached
    case serverError(String)
    case invalidImage
    case noTextFound
    
    var errorDescription: String? {
        switch self {
        case .invalidResponse:
            return "Invalid response from server"
        case .authenticationRequired:
            return "Please sign in to continue"
        case .limitReached:
            return "You've used your free preview. Upgrade to Pro for unlimited replies."
        case .serverError(let message):
            return message
        case .invalidImage:
            return "Could not process the image"
        case .noTextFound:
            return "Could not find text in the screenshot. Try a clearer crop or paste the text instead."
        }
    }
}
