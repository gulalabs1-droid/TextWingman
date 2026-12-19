import SwiftUI
import PhotosUI

struct ReplyComposer: View {
    @State private var messageText = ""
    @State private var selectedContext: RelationshipContext = .crush
    @State private var isGenerating = false
    @State private var replies: [GeneratedReply] = []
    @State private var editedTexts: [UUID: String] = [:]
    @State private var errorMessage: String?
    @State private var selectedImage: PhotosPickerItem?
    @State private var isExtractingText = false
    @State private var isDemo = false
    @State private var showPaywall = false
    @State private var limitReached = false
    @State private var showSignIn = false
    @State private var showAIConsent = false
    @State private var pendingAction: PendingAction?
    
    @ObservedObject private var authManager = AuthManager.shared
    @ObservedObject private var usageManager = UsageManager.shared
    
    @FocusState private var isTextFieldFocused: Bool
    @Environment(\.openURL) private var openURL
    
    enum PendingAction {
        case generate
        case extractFromImage(Data)
    }
    
    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(spacing: Theme.Spacing.lg) {
                    headerSection
                    
                    inputSection
                        .id("input")
                    
                    if let error = errorMessage {
                        errorBanner(error)
                    }
                    
                    if !replies.isEmpty {
                        RepliesSection(
                            replies: replies,
                            isDemo: isDemo,
                            editedTexts: $editedTexts,
                            onTryOwn: tryOwnText
                        )
                        .id("replies")
                        .transition(.opacity.combined(with: .move(edge: .bottom)))
                    }
                    
                    if replies.isEmpty && !isGenerating {
                        examplesSection
                    }
                    
                    Spacer(minLength: 100)
                }
                .padding(.horizontal, Theme.Spacing.md)
                .padding(.top, Theme.Spacing.md)
                .frame(maxWidth: 680) // Constrain for iPad/Mac
                .frame(maxWidth: .infinity)
            }
            .onChange(of: replies) { _, _ in
                withAnimation {
                    proxy.scrollTo("replies", anchor: .top)
                }
            }
        }
        .background(Theme.ink.ignoresSafeArea())
        .onChange(of: selectedImage) { _, newItem in
            if let item = newItem {
                handleImageSelection(item)
                selectedImage = nil
            }
        }
        .sheet(isPresented: $showPaywall) {
            PaywallView(isPresented: $showPaywall)
                .presentationDetents([.large])
                .presentationDragIndicator(.visible)
        }
        .sheet(isPresented: $showSignIn) {
            SignInSheet(isPresented: $showSignIn)
        }
        .sheet(isPresented: $showAIConsent) {
            AIConsentModal(isPresented: $showAIConsent, onAccept: {
                executePendingAction()
            })
        }
        .safeAreaInset(edge: .bottom) {
            if replies.isEmpty {
                stickyButton
            }
        }
        .task {
            await usageManager.fetchUsage()
        }
    }
    
    private var headerSection: some View {
        VStack(spacing: Theme.Spacing.sm) {
            HStack {
                LogoView()
                Spacer()
                
                if authManager.isAuthenticated {
                    if let email = authManager.user?.email {
                        Text(email)
                            .font(.system(size: 12))
                            .foregroundColor(Theme.sage.opacity(0.6))
                            .lineLimit(1)
                    }
                } else {
                    Button(action: { showSignIn = true }) {
                        Text("Sign in")
                            .font(.system(size: 14, weight: .semibold))
                            .foregroundColor(Theme.sage.opacity(0.65))
                    }
                }
            }
            
            VStack(spacing: Theme.Spacing.xs) {
                Text("Paste the text they sent.")
                    .font(.system(size: 24, weight: .heavy))
                    .foregroundColor(Theme.cream)
                
                Text("Get a free reply you can make yours.")
                    .font(.system(size: 24, weight: .heavy))
                    .foregroundColor(Theme.brand)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            
            Text("Short, playful or warm. Choose what you would actually send.")
                .font(.system(size: 14))
                .foregroundColor(Theme.sage.opacity(0.6))
                .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
    
    private var inputSection: some View {
        VStack(spacing: Theme.Spacing.md) {
            ContextSelector(selectedContext: $selectedContext)
            
            VStack(alignment: .leading, spacing: Theme.Spacing.sm) {
                HStack {
                    Text("What did they say?")
                        .font(.system(size: 14, weight: .semibold))
                        .foregroundColor(Theme.cream.opacity(0.8))
                    
                    Spacer()
                    
                    if messageText.isEmpty && replies.isEmpty {
                        Button(action: showExampleReply) {
                            Text("See an example")
                                .font(.system(size: 13, weight: .semibold))
                                .foregroundColor(Theme.brandSoft)
                        }
                    }
                }
                
                TextEditor(text: $messageText)
                    .font(.system(size: 16))
                    .foregroundColor(Theme.cream)
                    .scrollContentBackground(.hidden)
                    .focused($isTextFieldFocused)
                    .frame(minHeight: 88, maxHeight: 200)
                    .padding(14)
                    .background(Color.black.opacity(0.4))
                    .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.lg))
                    .overlay(
                        RoundedRectangle(cornerRadius: Theme.Radius.lg)
                            .stroke(
                                isTextFieldFocused ? Theme.brand.opacity(0.6) : Color.white.opacity(0.08),
                                lineWidth: 1
                            )
                    )
                    .overlay(alignment: .topLeading) {
                        if messageText.isEmpty {
                            Text("Paste what they said…")
                                .font(.system(size: 16))
                                .foregroundColor(Theme.sage.opacity(0.4))
                                .padding(.horizontal, 18)
                                .padding(.vertical, 22)
                                .allowsHitTesting(false)
                        }
                    }
                
                Text("Remove names and numbers before generating. Your text is processed by AI.")
                    .font(.system(size: 12))
                    .foregroundColor(Theme.sage.opacity(0.5))
            }
            
            HStack(spacing: Theme.Spacing.sm) {
                Button(action: generateReplies) {
                    HStack(spacing: 8) {
                        if isGenerating {
                            ProgressView()
                                .tint(Theme.brandInk)
                                .scaleEffect(0.8)
                            Text("Writing your replies...")
                        } else {
                            Text("Get my reply")
                            Image(systemName: "bolt.fill")
                                .font(.system(size: 14))
                        }
                    }
                    .secondaryButtonStyle()
                }
                .disabled(isGenerating || isExtractingText)
                #if canImport(UIKit)
                .sensoryFeedback(.impact(weight: .medium), trigger: isGenerating)
                #endif
                
                PhotosPicker(selection: $selectedImage, matching: .screenshots) {
                    HStack(spacing: 8) {
                        if isExtractingText {
                            ProgressView()
                                .tint(Theme.brandInk)
                                .scaleEffect(0.8)
                            Text("Reading…")
                        } else {
                            Image(systemName: "photo")
                                .font(.system(size: 14, weight: .semibold))
                            Text("Screenshot")
                        }
                    }
                    .primaryButtonStyle()
                }
                .disabled(isGenerating || isExtractingText)
            }
            
            #if canImport(UIKit)
            PasteButton(payloadType: String.self) { strings in
                if let text = strings.first {
                    messageText = text
                }
            }
            .buttonBorderShape(.roundedRectangle(radius: Theme.Radius.md))
            .tint(Theme.brand)
            #endif
            
            usageIndicator
        }
        .cardStyle()
    }
    
    private var usageIndicator: some View {
        Group {
            if usageManager.isPro || StoreManager.shared.isPro {
                Text("Pro · Unlimited replies")
                    .font(.system(size: 11))
                    .foregroundColor(Theme.brand)
            } else {
                Text("\(usageManager.remaining) of 3 free uses remaining · Resets in 24h")
                    .font(.system(size: 11))
                    .foregroundColor(Theme.sage.opacity(0.6))
            }
        }
        .frame(maxWidth: .infinity)
    }
    
    private var stickyButton: some View {
        VStack(spacing: 0) {
            LinearGradient(
                colors: [Theme.ink.opacity(0), Theme.ink],
                startPoint: .top,
                endPoint: .bottom
            )
            .frame(height: 32)
            
            Button(action: {
                if messageText.isEmpty {
                    isTextFieldFocused = true
                } else {
                    generateReplies()
                }
            }) {
                Text(buttonLabel)
                    .font(.system(size: 15, weight: .heavy))
                    .foregroundColor(Theme.brandInk)
                    .frame(maxWidth: .infinity)
                    .frame(height: 48)
                    .background(Theme.brand)
                    .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.lg))
            }
            .disabled(isGenerating || isExtractingText)
            .padding(.horizontal, Theme.Spacing.md)
            .padding(.bottom, Theme.Spacing.md)
            .background(Theme.ink)
        }
    }
    
    private var buttonLabel: String {
        if isGenerating {
            return "Writing your replies..."
        } else if messageText.isEmpty {
            return "Paste or upload to start"
        } else {
            return "Get my reply"
        }
    }
    
    private func errorBanner(_ message: String) -> some View {
        VStack(alignment: .leading, spacing: Theme.Spacing.sm) {
            Text(message)
                .font(.system(size: 14))
                .foregroundColor(Theme.error)
            
            if limitReached {
                Button(action: { showPaywall = true }) {
                    Text("See Pro plans starting at $4.99")
                        .font(.system(size: 14, weight: .bold))
                        .foregroundColor(Theme.brand)
                        .underline()
                }
            }
        }
        .padding(Theme.Spacing.md)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.error.opacity(0.1))
        .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.md))
        .overlay(
            RoundedRectangle(cornerRadius: Theme.Radius.md)
                .stroke(Theme.error.opacity(0.3), lineWidth: 1)
        )
    }
    
    private var examplesSection: some View {
        VStack(alignment: .leading, spacing: Theme.Spacing.md) {
            Text("TRY AN EXAMPLE")
                .font(.system(size: 10, weight: .heavy))
                .tracking(1.5)
                .foregroundColor(Theme.sage.opacity(0.4))
            
            LazyVGrid(columns: [
                GridItem(.flexible()),
                GridItem(.flexible())
            ], spacing: Theme.Spacing.sm) {
                ForEach(DemoReply.examples.prefix(4), id: \.message) { example in
                    ExampleChip(
                        label: exampleLabel(for: example.message),
                        action: { showExample(example) }
                    )
                }
            }
        }
    }
    
    private func exampleLabel(for message: String) -> String {
        switch message.lowercased() {
        case "haha maybe, depends who's asking":
            return "She said \"maybe\""
        case "we need to talk":
            return "\"We need to talk\""
        case "lol":
            return "Dry \"lol\""
        case "wyd":
            return "\"wyd\""
        default:
            return "\"\(message.prefix(20))...\""
        }
    }
    
    private func showExample(_ example: DemoReply) {
        isDemo = true
        replies = example.replies
        editedTexts = [:]
        errorMessage = nil
    }
    
    private func showExampleReply() {
        if let example = DemoReply.examples.first {
            showExample(example)
        }
    }
    
    private func tryOwnText() {
        isDemo = false
        replies = []
        messageText = ""
        isTextFieldFocused = true
    }
    
    private func generateReplies() {
        guard !messageText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
            errorMessage = "Enter a message to get started."
            return
        }
        
        // Check AI consent (Guideline 5.1.2(i))
        if !AIConsentModal.hasAcceptedConsent {
            pendingAction = .generate
            showAIConsent = true
            return
        }
        
        executeGenerate()
    }
    
    private func executeGenerate() {
        isGenerating = true
        errorMessage = nil
        limitReached = false
        isDemo = false
        
        #if canImport(UIKit)
        let generator = UIImpactFeedbackGenerator(style: .medium)
        generator.impactOccurred()
        #endif
        
        Task {
            do {
                let newReplies = try await APIService.shared.generateReplies(
                    message: messageText,
                    context: selectedContext
                )
                
                await MainActor.run {
                    withAnimation(.easeOut(duration: 0.3)) {
                        replies = newReplies
                        editedTexts = [:]
                        isGenerating = false
                    }
                    
                    #if canImport(UIKit)
                    let successGenerator = UINotificationFeedbackGenerator()
                    successGenerator.notificationOccurred(.success)
                    #endif
                }
            } catch let error as APIError {
                await MainActor.run {
                    isGenerating = false
                    errorMessage = error.errorDescription
                    
                    if case .limitReached = error {
                        limitReached = true
                        showPaywall = true
                    }
                }
            } catch {
                await MainActor.run {
                    isGenerating = false
                    errorMessage = "Something went wrong. Please try again."
                }
            }
        }
    }
    
    private func handleImageSelection(_ item: PhotosPickerItem) {
        Task {
            guard let data = try? await item.loadTransferable(type: Data.self) else {
                errorMessage = "Could not load the selected image"
                return
            }
            
            // Check AI consent before OCR
            if !AIConsentModal.hasAcceptedConsent {
                pendingAction = .extractFromImage(data)
                showAIConsent = true
                return
            }
            
            await extractTextFromImageData(data)
        }
    }
    
    private func extractTextFromImageData(_ data: Data) async {
        await MainActor.run {
            isExtractingText = true
            errorMessage = nil
        }
        
        #if canImport(UIKit)
        guard let image = UIImage(data: data) else {
            await MainActor.run {
                isExtractingText = false
                errorMessage = "Could not process the image"
            }
            return
        }
        
        do {
            let result = try await APIService.shared.extractText(from: image)
            
            await MainActor.run {
                // Don't auto-generate - let user review/redact first
                messageText = result.text
                isExtractingText = false
                
                // Auto-select relationship context if detected
                if let relationship = result.relationship {
                    if let context = RelationshipContext(rawValue: relationship) {
                        selectedContext = context
                    }
                }
            }
        } catch {
            await MainActor.run {
                isExtractingText = false
                errorMessage = error.localizedDescription
            }
        }
        #endif
    }
    
    private func executePendingAction() {
        guard let action = pendingAction else { return }
        pendingAction = nil
        
        switch action {
        case .generate:
            executeGenerate()
        case .extractFromImage(let data):
            Task {
                await extractTextFromImageData(data)
            }
        }
    }
}

private struct ExampleChip: View {
    let label: String
    let action: () -> Void
    
    var body: some View {
        Button(action: action) {
            Text(label)
                .font(.system(size: 13, weight: .bold))
                .foregroundColor(Theme.cream.opacity(0.8))
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, 12)
                .padding(.vertical, 10)
                .background(Color.white.opacity(0.03))
                .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.lg))
                .overlay(
                    RoundedRectangle(cornerRadius: Theme.Radius.lg)
                        .stroke(Color.white.opacity(0.07), lineWidth: 1)
                )
        }
    }
}

private struct LogoView: View {
    var body: some View {
        HStack(spacing: 10) {
            ZStack {
                RoundedRectangle(cornerRadius: 10)
                    .fill(Theme.brand)
                    .frame(width: 32, height: 32)
                    .rotationEffect(.degrees(-11))
                
                Image(systemName: "paperplane.fill")
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundColor(Theme.brandInk)
            }
            
            HStack(spacing: 0) {
                Text("text")
                    .font(.system(size: 18, weight: .medium))
                    .foregroundColor(Theme.cream)
                Text("wingman")
                    .font(.system(size: 18, weight: .heavy))
                    .foregroundColor(Theme.brand)
            }
        }
    }
}

#Preview {
    ReplyComposer()
}
