import SwiftUI

/// One-time consent modal for AI data processing (Guideline 5.1.2(i))
struct AIConsentModal: View {
    @Binding var isPresented: Bool
    let onAccept: () -> Void
    
    var body: some View {
        VStack(spacing: Theme.Spacing.lg) {
            Spacer()
            
            VStack(spacing: Theme.Spacing.md) {
                Image(systemName: "cpu")
                    .font(.system(size: 40))
                    .foregroundColor(Theme.brand)
                
                Text("AI-Powered Replies")
                    .font(.system(size: 22, weight: .heavy))
                    .foregroundColor(Theme.cream)
                
                Text("Text Wingman uses AI to generate reply suggestions")
                    .font(.system(size: 15))
                    .foregroundColor(Theme.sage)
                    .multilineTextAlignment(.center)
            }
            
            VStack(alignment: .leading, spacing: Theme.Spacing.md) {
                ConsentRow(
                    icon: "arrow.up.doc",
                    title: "What we send",
                    description: "The text or screenshot you paste is sent to OpenAI's API to generate reply suggestions."
                )
                
                ConsentRow(
                    icon: "icloud.and.arrow.up",
                    title: "What we save",
                    description: "If you're signed in, your conversations and generated replies are saved to your account so you can access them later."
                )
                
                ConsentRow(
                    icon: "lock.shield",
                    title: "Your privacy",
                    description: "We never share your data with third parties for marketing. OpenAI does not use API data to train their models."
                )
                
                ConsentRow(
                    icon: "hand.raised",
                    title: "You're in control",
                    description: "Remove names and phone numbers before pasting. You review and send every reply yourself."
                )
            }
            .padding(Theme.Spacing.md)
            .background(Color.white.opacity(0.03))
            .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.lg))
            
            VStack(spacing: Theme.Spacing.sm) {
                Button(action: accept) {
                    Text("I understand, continue")
                        .font(.system(size: 16, weight: .heavy))
                        .foregroundColor(Theme.brandInk)
                        .frame(maxWidth: .infinity)
                        .frame(height: 52)
                        .background(Theme.brand)
                        .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.lg))
                }
                
                Link("Read our Privacy Policy", destination: URL(string: "https://textwingman.app/privacy")!)
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundColor(Theme.brandSoft)
            }
            
            Spacer()
        }
        .padding(Theme.Spacing.lg)
        .background(Theme.panel.ignoresSafeArea())
    }
    
    private func accept() {
        UserDefaults.standard.set(true, forKey: "ai_consent_accepted")
        isPresented = false
        onAccept()
    }
    
    static var hasAcceptedConsent: Bool {
        UserDefaults.standard.bool(forKey: "ai_consent_accepted")
    }
}

private struct ConsentRow: View {
    let icon: String
    let title: String
    let description: String
    
    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: icon)
                .font(.system(size: 16, weight: .semibold))
                .foregroundColor(Theme.brand)
                .frame(width: 24, height: 24)
            
            VStack(alignment: .leading, spacing: 4) {
                Text(title)
                    .font(.system(size: 14, weight: .bold))
                    .foregroundColor(Theme.cream)
                
                Text(description)
                    .font(.system(size: 13))
                    .foregroundColor(Theme.sage)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
    }
}

#Preview {
    AIConsentModal(isPresented: .constant(true), onAccept: {})
}
