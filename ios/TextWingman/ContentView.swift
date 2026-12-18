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
            
            PricingTab()
                .tabItem {
                    Label("Pro", systemImage: "crown")
                }
                .tag(1)
            
            AboutTab()
                .tabItem {
                    Label("About", systemImage: "info.circle")
                }
                .tag(2)
        }
        .tint(Theme.brand)
    }
}

struct PricingTab: View {
    var body: some View {
        ScrollView {
            VStack(spacing: Theme.Spacing.xl) {
                VStack(spacing: Theme.Spacing.sm) {
                    Image(systemName: "crown.fill")
                        .font(.system(size: 40))
                        .foregroundColor(Theme.brand)
                    
                    Text("Text Wingman Pro")
                        .font(.system(size: 24, weight: .heavy))
                        .foregroundColor(Theme.cream)
                    
                    Text("Unlimited replies, coaching, and more")
                        .font(.system(size: 15))
                        .foregroundColor(Theme.sage)
                }
                .padding(.top, Theme.Spacing.xl)
                
                VStack(alignment: .leading, spacing: Theme.Spacing.md) {
                    FeatureRow(icon: "infinity", text: "Unlimited replies and Coach Mode")
                    FeatureRow(icon: "clock.arrow.circlepath", text: "Saved conversation history")
                    FeatureRow(icon: "sparkles", text: "Openers, decodes and follow-up ideas")
                    FeatureRow(icon: "hand.raised", text: "You review and send every reply")
                }
                .padding(Theme.Spacing.lg)
                .cardStyle()
                
                VStack(spacing: Theme.Spacing.md) {
                    PricingCard(
                        title: "Weekend Pass",
                        price: "$3.99",
                        period: "once",
                        detail: "72 hours from payment · No renewal",
                        isPopular: false
                    )
                    
                    PricingCard(
                        title: "Pro Monthly",
                        price: "$12.99",
                        period: "/mo",
                        detail: "Billed monthly · Cancel anytime",
                        isPopular: false
                    )
                    
                    PricingCard(
                        title: "Pro Annual",
                        price: "$99.99",
                        period: "/year",
                        detail: "Save 36% · $8.33/mo equivalent",
                        isPopular: true
                    )
                }
                
                Button(action: openPricing) {
                    Text("View all plans on textwingman.app")
                        .primaryButtonStyle()
                }
                .padding(.horizontal, Theme.Spacing.md)
                
                Spacer(minLength: 50)
            }
            .padding(.horizontal, Theme.Spacing.md)
        }
        .background(Theme.ink.ignoresSafeArea())
    }
    
    private func openPricing() {
        if let url = URL(string: "https://textwingman.app/pricing") {
            UIApplication.shared.open(url)
        }
    }
}

private struct FeatureRow: View {
    let icon: String
    let text: String
    
    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: icon)
                .font(.system(size: 16, weight: .semibold))
                .foregroundColor(Theme.brand)
                .frame(width: 24)
            
            Text(text)
                .font(.system(size: 15))
                .foregroundColor(Theme.cream)
            
            Spacer()
        }
    }
}

private struct PricingCard: View {
    let title: String
    let price: String
    let period: String
    let detail: String
    let isPopular: Bool
    
    var body: some View {
        VStack(alignment: .leading, spacing: Theme.Spacing.sm) {
            if isPopular {
                Text("BEST VALUE")
                    .font(.system(size: 10, weight: .heavy))
                    .foregroundColor(Theme.brandInk)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 4)
                    .background(Theme.brand)
                    .clipShape(Capsule())
            }
            
            Text(title)
                .font(.system(size: 16, weight: .bold))
                .foregroundColor(Theme.cream)
            
            HStack(alignment: .firstTextBaseline, spacing: 2) {
                Text(price)
                    .font(.system(size: 28, weight: .heavy))
                    .foregroundColor(Theme.cream)
                
                Text(period)
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundColor(Theme.sage)
            }
            
            Text(detail)
                .font(.system(size: 12))
                .foregroundColor(Theme.sage)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(Theme.Spacing.md)
        .background(isPopular ? Theme.brand.opacity(0.1) : Color.white.opacity(0.04))
        .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.lg))
        .overlay(
            RoundedRectangle(cornerRadius: Theme.Radius.lg)
                .stroke(isPopular ? Theme.brand : Color.white.opacity(0.1), lineWidth: 1)
        )
    }
}

struct AboutTab: View {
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
                    LinkButton(title: "Visit textwingman.app", url: "https://textwingman.app")
                    LinkButton(title: "Privacy Policy", url: "https://textwingman.app/privacy")
                    LinkButton(title: "Terms of Service", url: "https://textwingman.app/terms")
                }
                
                Text("Version 1.0")
                    .font(.system(size: 12))
                    .foregroundColor(Theme.sage.opacity(0.5))
                
                Spacer(minLength: 50)
            }
            .padding(.horizontal, Theme.Spacing.md)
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
    
    var body: some View {
        Button(action: {
            if let linkUrl = URL(string: url) {
                UIApplication.shared.open(linkUrl)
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
