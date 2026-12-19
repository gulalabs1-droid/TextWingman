import Foundation

/// Manages usage tracking and syncs with backend
@MainActor
final class UsageManager: ObservableObject {
    static let shared = UsageManager()
    
    @Published var usageCount: Int = 0
    @Published var remaining: Int = 3
    @Published var isPro: Bool = false
    @Published var canGenerate: Bool = true
    @Published var isLoading: Bool = false
    
    private let baseURL = "https://textwingman.app"
    
    private init() {
        Task {
            await fetchUsage()
        }
    }
    
    func fetchUsage() async {
        isLoading = true
        defer { isLoading = false }
        
        let url = URL(string: "\(baseURL)/api/usage")!
        var request = URLRequest(url: url)
        request.httpMethod = "GET"
        
        // Add auth header if available
        if let token = AuthManager.shared.accessToken {
            request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }
        
        do {
            let (data, response) = try await URLSession.shared.data(for: request)
            
            guard let httpResponse = response as? HTTPURLResponse,
                  httpResponse.statusCode == 200 else {
                return
            }
            
            let usageResponse = try JSONDecoder().decode(UsageResponse.self, from: data)
            
            usageCount = usageResponse.usageCount
            remaining = usageResponse.remaining
            isPro = usageResponse.isPro
            canGenerate = usageResponse.canGenerate
        } catch {
            print("Failed to fetch usage: \(error)")
        }
    }
    
    func decrementLocal() {
        if !isPro && remaining > 0 {
            remaining -= 1
            usageCount += 1
            canGenerate = remaining > 0
        }
    }
}

struct UsageResponse: Decodable {
    let usageCount: Int
    let remaining: Int
    let limit: Int
    let canGenerate: Bool
    let isPro: Bool
    let tier: String?
    
    enum CodingKeys: String, CodingKey {
        case usageCount
        case remaining
        case limit
        case canGenerate
        case isPro
        case tier
    }
    
    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        usageCount = try container.decodeIfPresent(Int.self, forKey: .usageCount) ?? 0
        remaining = try container.decodeIfPresent(Int.self, forKey: .remaining) ?? 3
        limit = try container.decodeIfPresent(Int.self, forKey: .limit) ?? 3
        canGenerate = try container.decodeIfPresent(Bool.self, forKey: .canGenerate) ?? true
        isPro = try container.decodeIfPresent(Bool.self, forKey: .isPro) ?? false
        tier = try container.decodeIfPresent(String.self, forKey: .tier)
    }
}
