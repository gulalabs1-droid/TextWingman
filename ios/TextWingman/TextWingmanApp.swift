import SwiftUI

@main
struct TextWingmanApp: App {
    @StateObject private var authManager = AuthManager.shared
    @StateObject private var storeManager = StoreManager.shared
    @StateObject private var usageManager = UsageManager.shared
    
    var body: some Scene {
        WindowGroup {
            ContentView()
                .preferredColorScheme(.dark)
                .environmentObject(authManager)
                .environmentObject(storeManager)
                .environmentObject(usageManager)
                .onOpenURL { url in
                    handleURL(url)
                }
        }
        #if os(macOS)
        .defaultSize(width: 420, height: 740)
        #endif
    }
    
    private func handleURL(_ url: URL) {
        // Handle textwingman://auth-callback for OAuth redirects
        guard url.scheme == "textwingman" else { return }
        
        if url.host == "auth-callback" {
            // Parse auth callback parameters
            // The Supabase auth flow will handle the token exchange
            print("Auth callback received: \(url)")
        }
    }
}
