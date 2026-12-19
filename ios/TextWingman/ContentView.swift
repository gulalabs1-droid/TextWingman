import SwiftUI

struct ContentView: View {
    @State private var selectedTab = 0
    
    var body: some View {
        TabView(selection: $selectedTab) {
            ReplyComposer()
                .tabItem {
                    Label("Reply", systemImage: "bubble.left.and.bubble.right")
                }
                .tag(0)
            
            ProTab()
                .tabItem {
                    Label("Pro", systemImage: "crown")
                }
                .tag(1)
            
            AccountView()
                .tabItem {
                    Label("Account", systemImage: "person.circle")
                }
                .tag(2)
            
            AboutTab()
                .tabItem {
                    Label("About", systemImage: "info.circle")
                }
                .tag(3)
        }
        .tint(Theme.brand)
    }
}

struct AboutTab: View {
    @Environment(\.openURL) private var openURL
    
    var body: some View {
        ScrollView {
            VStack(spacing: Theme.Spacing.xl) {
                VStack(spacing: Theme.Spacing.md) {
                    ZStack {
                        RoundedRectangle(cornerRadius: 20)
                            .fill(Theme.brand)
                            .frame(width: 80, height: 80)
                            .rotationEffect(.degrees(-11))
                        
                        Image(systemName: "paperplane.fill")
                            .font(.system(size: 32, weight: .semibold))
                            .foregroundColor(Theme.brandInk)
                    }
                    
                    Text("Text Wingman")
                        .font(.system(size: 28, weight: .heavy))
                        .foregroundColor(Theme.cream)
                    
                    Text("by Gula Labs")
                        .font(.system(size: 15))
                        .foregroundColor(Theme.sage)
                }
                .padding(.top, Theme.Spacing.xl)
                
                VStack(alignment: .leading, spacing: Theme.Spacing.lg) {
                    AboutSection(
                        title: "What is Text Wingman?",
                        content: "Text Wingman is your AI-powered texting coach. Paste a message you received and get three reply options: shorter, spicier, or softer. Choose what sounds like you, edit if you want, then copy and send."
                    )
                    
                    AboutSection(
                        title: "How it works",
                        content: "1. Paste the text they sent or upload a screenshot\n2. Pick your relationship context (dating, friend, work)\n3. Get 3 different reply options\n4. Edit to make it yours, then copy and send"
                    )
                    
                    AboutSection(
                        title: "Privacy first",
                        content: "Text Wingman never connects to your inbox. We only see the text you choose to share. Remove names and phone numbers before pasting. You review and send every reply yourself."
                    )
                    
                    AboutSection(
                        title: "Our philosophy",
                        content: "We believe in warm, genuine communication. No pickup artist tricks, no manipulation. Just helpful suggestions that keep you sounding like yourself."
                    )
                }
                .padding(Theme.Spacing.lg)
                .cardStyle()
                
                VStack(spacing: Theme.Spacing.md) {
                    LinkButton(title: "Visit textwingman.app", url: "https://textwingman.app", openURL: openURL)
                    LinkButton(title: "Privacy Policy", url: "https://textwingman.app/privacy", openURL: openURL)
                    LinkButton(title: "Terms of Service", url: "https://textwingman.app/terms", openURL: openURL)
                }
                
                Text("Version \(Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1.0")")
                    .font(.system(size: 12))
                    .foregroundColor(Theme.sage.opacity(0.5))
                
                Spacer(minLength: 50)
            }
            .padding(.horizontal, Theme.Spacing.md)
            .frame(maxWidth: 680)
            .frame(maxWidth: .infinity)
        }
        .background(Theme.ink.ignoresSafeArea())
    }
}

private struct AboutSection: View {
    let title: String
    let content: String
    
    var body: some View {
        VStack(alignment: .leading, spacing: Theme.Spacing.sm) {
            Text(title)
                .font(.system(size: 16, weight: .bold))
                .foregroundColor(Theme.cream)
            
            Text(content)
                .font(.system(size: 14))
                .foregroundColor(Theme.sage)
                .lineSpacing(4)
        }
    }
}

private struct LinkButton: View {
    let title: String
    let url: String
    let openURL: OpenURLAction
    
    var body: some View {
        Button(action: {
            if let linkUrl = URL(string: url) {
                openURL(linkUrl)
            }
        }) {
            HStack {
                Text(title)
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundColor(Theme.cream)
                
                Spacer()
                
                Image(systemName: "arrow.up.right")
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundColor(Theme.sage)
            }
            .padding(Theme.Spacing.md)
            .background(Color.white.opacity(0.04))
            .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.md))
            .overlay(
                RoundedRectangle(cornerRadius: Theme.Radius.md)
                    .stroke(Color.white.opacity(0.1), lineWidth: 1)
            )
        }
    }
}

#Preview {
    ContentView()
}
