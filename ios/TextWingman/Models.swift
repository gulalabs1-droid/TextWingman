import Foundation

enum ReplyTone: String, CaseIterable, Identifiable {
    case shorter
    case spicier
    case softer
    
    var id: String { rawValue }
    
    var label: String {
        switch self {
        case .shorter: return "Keep it short"
        case .spicier: return "Another angle"
        case .softer: return "Keep it warm"
        }
    }
    
    var description: String {
        switch self {
        case .shorter: return "Brief, casual, low-effort"
        case .spicier: return "Playful, bold, confident"
        case .softer: return "Warm, genuine, thoughtful"
        }
    }
}

enum RelationshipContext: String, CaseIterable, Identifiable {
    case crush = "crush"
    case friend = "friend"
    case work = "work"
    
    var id: String { rawValue }
    
    var label: String {
        switch self {
        case .crush: return "Dating"
        case .friend: return "Friend"
        case .work: return "Work"
        }
    }
}

enum AppMode: String, CaseIterable, Identifiable {
    case reply
    case decode
    case opener
    case revive
    
    var id: String { rawValue }
    
    var label: String {
        switch self {
        case .reply: return "Reply"
        case .decode: return "Decode"
        case .opener: return "Opener"
        case .revive: return "Revive"
        }
    }
    
    var description: String {
        switch self {
        case .reply: return "Get 3 reply options"
        case .decode: return "Understand what they mean"
        case .opener: return "Start the conversation"
        case .revive: return "Restart a dead chat"
        }
    }
    
    var icon: String {
        switch self {
        case .reply: return "bubble.left.and.bubble.right"
        case .decode: return "magnifyingglass"
        case .opener: return "hand.wave"
        case .revive: return "arrow.counterclockwise"
        }
    }
}

struct GeneratedReply: Identifiable, Equatable {
    let id = UUID()
    let tone: ReplyTone
    let text: String
    var editedText: String?
    
    var displayText: String {
        editedText ?? text
    }
}

struct GenerateResponse: Decodable {
    let replies: [ReplyData]
    let isPro: Bool?
    
    struct ReplyData: Decodable {
        let tone: String
        let text: String
    }
}

struct ExtractTextResponse: Decodable {
    let fullConversation: String?
    let lastReceived: String?
    let extractedText: String?
    let messageCount: Int?
    let confidence: String?
    let platform: String?
    let error: String?
    
    enum CodingKeys: String, CodingKey {
        case fullConversation = "full_conversation"
        case lastReceived = "last_received"
        case extractedText = "extracted_text"
        case messageCount = "message_count"
        case confidence
        case platform
        case error
    }
}

struct PricingPlan: Identifiable {
    let id: String
    let name: String
    let price: String
    let detail: String
    let badge: String?
    
    static let weekend = PricingPlan(
        id: "weekend",
        name: "Weekend Pass",
        price: "$3.99 once",
        detail: "72 hours from payment · No renewal",
        badge: nil
    )
    
    static let annual = PricingPlan(
        id: "annual",
        name: "Annual",
        price: "$8.33/mo",
        detail: "$99.99 billed yearly",
        badge: "Save 36%"
    )
    
    static let monthly = PricingPlan(
        id: "monthly",
        name: "Monthly",
        price: "$12.99/mo",
        detail: "Billed monthly",
        badge: nil
    )
    
    static let all: [PricingPlan] = [weekend, annual, monthly]
}

struct DemoReply {
    let message: String
    let context: RelationshipContext
    let replies: [GeneratedReply]
    
    static let examples: [DemoReply] = [
        DemoReply(
            message: "haha maybe, depends who's asking",
            context: .crush,
            replies: [
                GeneratedReply(tone: .shorter, text: "me. coffee friday?"),
                GeneratedReply(tone: .spicier, text: "your favorite bad influence, obviously"),
                GeneratedReply(tone: .softer, text: "i had fun last time. wanna do it again?")
            ]
        ),
        DemoReply(
            message: "we need to talk",
            context: .crush,
            replies: [
                GeneratedReply(tone: .shorter, text: "okay, what's on your mind?"),
                GeneratedReply(tone: .spicier, text: "sure, when works for you?"),
                GeneratedReply(tone: .softer, text: "of course. i'm here, what's up?")
            ]
        ),
        DemoReply(
            message: "lol",
            context: .crush,
            replies: [
                GeneratedReply(tone: .shorter, text: "fair enough"),
                GeneratedReply(tone: .spicier, text: "glad i got a laugh"),
                GeneratedReply(tone: .softer, text: "haha i'll take it")
            ]
        ),
        DemoReply(
            message: "wyd",
            context: .crush,
            replies: [
                GeneratedReply(tone: .shorter, text: "just out, you up?"),
                GeneratedReply(tone: .spicier, text: "about to get into trouble, you in?"),
                GeneratedReply(tone: .softer, text: "nothing much. what are you up to?")
            ]
        )
    ]
}
