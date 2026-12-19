import SwiftUI

struct ReplyCard: View {
    let reply: GeneratedReply
    @Binding var editedText: String?
    let onCopy: () -> Void
    
    @State private var isEditing = false
    @State private var localEditText = ""
    @State private var copied = false
    @State private var showReportSheet = false
    @State private var reported = false
    
    var body: some View {
        VStack(alignment: .leading, spacing: Theme.Spacing.sm) {
            HStack {
                Text(reply.tone.label)
                    .font(.system(size: 12, weight: .bold))
                    .foregroundColor(Theme.sage.opacity(0.6))
                
                Spacer()
                
                // Report button (Guideline 1.2)
                Button(action: { showReportSheet = true }) {
                    Image(systemName: reported ? "flag.fill" : "flag")
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundColor(reported ? Theme.error : Theme.sage.opacity(0.5))
                }
                .padding(.trailing, 8)
                
                Button(action: copyReply) {
                    HStack(spacing: 6) {
                        Image(systemName: copied ? "checkmark" : "doc.on.doc")
                            .font(.system(size: 12, weight: .semibold))
                        Text(copied ? "Copied" : "Copy")
                            .font(.system(size: 12, weight: .bold))
                    }
                    .foregroundColor(Theme.cream)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 8)
                    .background(Color.white.opacity(0.1))
                    .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.md))
                    .overlay(
                        RoundedRectangle(cornerRadius: Theme.Radius.md)
                            .stroke(Color.white.opacity(0.1), lineWidth: 1)
                    )
                }
            }
            
            if isEditing {
                TextEditor(text: $localEditText)
                    .font(.system(size: 16))
                    .foregroundColor(Theme.cream)
                    .scrollContentBackground(.hidden)
                    .padding(12)
                    .frame(minHeight: 80)
                    .background(Color.black.opacity(0.3))
                    .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.md))
                    .overlay(
                        RoundedRectangle(cornerRadius: Theme.Radius.md)
                            .stroke(Theme.brand.opacity(0.4), lineWidth: 1)
                    )
            } else {
                Text(reply.displayText)
                    .font(.system(size: 16))
                    .foregroundColor(Theme.cream)
                    .textSelection(.enabled)
            }
            
            HStack {
                Button(action: toggleEdit) {
                    Text(isEditing ? "Done editing" : "Make it sound like you")
                        .font(.system(size: 13, weight: .semibold))
                        .foregroundColor(Theme.brandSoft)
                }
                
                Spacer()
            }
        }
        .padding(Theme.Spacing.md)
        .background(Color.white.opacity(0.04))
        .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.lg))
        .overlay(
            RoundedRectangle(cornerRadius: Theme.Radius.lg)
                .stroke(Color.white.opacity(0.1), lineWidth: 1)
        )
        .confirmationDialog("Report this reply", isPresented: $showReportSheet, titleVisibility: .visible) {
            Button("Inappropriate content", role: .destructive) { reportReply(reason: "inappropriate") }
            Button("Harmful or dangerous", role: .destructive) { reportReply(reason: "harmful") }
            Button("Poor quality", role: .none) { reportReply(reason: "quality") }
            Button("Cancel", role: .cancel) { }
        } message: {
            Text("Help us improve by reporting problematic AI-generated content.")
        }
    }
    
    private func reportReply(reason: String) {
        reported = true
        
        // Send report to backend (fire and forget)
        Task {
            let url = URL(string: "https://textwingman.app/api/track")!
            var request = URLRequest(url: url)
            request.httpMethod = "POST"
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            
            let body: [String: Any] = [
                "event": "reply_reported",
                "data": [
                    "reason": reason,
                    "tone": reply.tone.rawValue,
                    "text_length": reply.text.count
                ]
            ]
            request.httpBody = try? JSONSerialization.data(withJSONObject: body)
            
            _ = try? await URLSession.shared.data(for: request)
        }
        
        // Show feedback
        #if canImport(UIKit)
        let generator = UINotificationFeedbackGenerator()
        generator.notificationOccurred(.success)
        #endif
    }
    
    private func copyReply() {
        let textToCopy = isEditing ? localEditText : reply.displayText
        ClipboardHelper.copyToClipboard(textToCopy)
        
        withAnimation(.easeInOut(duration: 0.2)) {
            copied = true
        }
        
        onCopy()
        
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) {
            withAnimation(.easeInOut(duration: 0.2)) {
                copied = false
            }
        }
    }
    
    private func toggleEdit() {
        if isEditing {
            editedText = localEditText != reply.text ? localEditText : nil
        } else {
            localEditText = editedText ?? reply.text
        }
        
        withAnimation(.easeInOut(duration: 0.2)) {
            isEditing.toggle()
        }
    }
}

struct RepliesSection: View {
    let replies: [GeneratedReply]
    let isDemo: Bool
    @Binding var editedTexts: [UUID: String]
    let onTryOwn: () -> Void
    
    var body: some View {
        VStack(alignment: .leading, spacing: Theme.Spacing.md) {
            if isDemo {
                VStack(alignment: .leading, spacing: 4) {
                    Text("EXAMPLE")
                        .font(.system(size: 10, weight: .heavy))
                        .tracking(1.5)
                        .foregroundColor(Theme.brandSoft)
                    
                    Text("Pre-written example. No free uses spent.")
                        .font(.system(size: 12))
                        .foregroundColor(Theme.sage.opacity(0.75))
                }
            } else {
                VStack(alignment: .leading, spacing: 4) {
                    Text("YOUR REPLIES ARE READY")
                        .font(.system(size: 10, weight: .heavy))
                        .tracking(1.5)
                        .foregroundColor(Theme.success)
                    
                    Text("Which one sounds like you?")
                        .font(.system(size: 18, weight: .bold))
                        .foregroundColor(Theme.cream)
                }
            }
            
            ForEach(replies) { reply in
                ReplyCard(
                    reply: reply,
                    editedText: Binding(
                        get: { editedTexts[reply.id] },
                        set: { editedTexts[reply.id] = $0 }
                    ),
                    onCopy: {}
                )
            }
            
            if isDemo {
                Button(action: onTryOwn) {
                    HStack {
                        Text("Now try it with your text")
                            .font(.system(size: 15, weight: .bold))
                        Image(systemName: "arrow.right")
                            .font(.system(size: 14, weight: .semibold))
                    }
                    .primaryButtonStyle()
                }
            } else {
                Text("You are in control. Copy a reply, edit it, and send it yourself.")
                    .font(.system(size: 12))
                    .foregroundColor(Theme.sage.opacity(0.6))
            }
        }
    }
}

#Preview {
    ScrollView {
        VStack(spacing: 16) {
            ReplyCard(
                reply: GeneratedReply(tone: .shorter, text: "sounds good"),
                editedText: .constant(nil),
                onCopy: {}
            )
            
            ReplyCard(
                reply: GeneratedReply(tone: .spicier, text: "i'm intrigued, tell me more"),
                editedText: .constant(nil),
                onCopy: {}
            )
        }
        .padding()
    }
    .background(Theme.ink)
}
