import SwiftUI
import AuthenticationServices

struct SignInSheet: View {
    @Binding var isPresented: Bool
    @ObservedObject private var authManager = AuthManager.shared
    
    @State private var mode: SignInMode = .options
    @State private var email = ""
    @State private var password = ""
    @State private var otpCode = ""
    @State private var showPassword = false
    @State private var localError: String?
    
    enum SignInMode {
        case options
        case emailPassword
        case emailOTP
        case verifyOTP
    }
    
    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: Theme.Spacing.lg) {
                    headerSection
                    
                    switch mode {
                    case .options:
                        optionsView
                    case .emailPassword:
                        emailPasswordView
                    case .emailOTP:
                        emailOTPView
                    case .verifyOTP:
                        verifyOTPView
                    }
                    
                    if let error = localError ?? authManager.error {
                        errorBanner(error)
                    }
                    
                    footerSection
                }
                .padding(Theme.Spacing.lg)
            }
            .background(Theme.panel.ignoresSafeArea())
            #if canImport(UIKit)
            .navigationBarTitleDisplayMode(.inline)
            #endif
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") {
                        isPresented = false
                    }
                    .foregroundColor(Theme.sage)
                }
            }
        }
        .onChange(of: authManager.isAuthenticated) { _, isAuthenticated in
            if isAuthenticated {
                isPresented = false
            }
        }
    }
    
    private var headerSection: some View {
        VStack(spacing: Theme.Spacing.md) {
            ZStack {
                RoundedRectangle(cornerRadius: 16)
                    .fill(Theme.brand)
                    .frame(width: 64, height: 64)
                    .rotationEffect(.degrees(-11))
                
                Image(systemName: "paperplane.fill")
                    .font(.system(size: 26, weight: .semibold))
                    .foregroundColor(Theme.brandInk)
            }
            
            Text("Sign in to Text Wingman")
                .font(.system(size: 22, weight: .heavy))
                .foregroundColor(Theme.cream)
            
            Text("Save your conversations and sync across devices")
                .font(.system(size: 14))
                .foregroundColor(Theme.sage)
                .multilineTextAlignment(.center)
        }
        .padding(.top, Theme.Spacing.lg)
    }
    
    private var optionsView: some View {
        VStack(spacing: Theme.Spacing.md) {
            SignInWithAppleButton(
                .signIn,
                onRequest: { request in
                    request.requestedScopes = [.email, .fullName]
                },
                onCompletion: handleAppleSignIn
            )
            .signInWithAppleButtonStyle(.white)
            .frame(height: 50)
            .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.lg))
            
            dividerWithText("or")
            
            Button(action: { mode = .emailOTP }) {
                HStack {
                    Image(systemName: "envelope.fill")
                        .font(.system(size: 16))
                    Text("Continue with Email")
                        .font(.system(size: 16, weight: .semibold))
                }
                .foregroundColor(Theme.cream)
                .frame(maxWidth: .infinity)
                .frame(height: 50)
                .background(Color.white.opacity(0.1))
                .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.lg))
                .overlay(
                    RoundedRectangle(cornerRadius: Theme.Radius.lg)
                        .stroke(Color.white.opacity(0.2), lineWidth: 1)
                )
            }
            
            Button(action: { mode = .emailPassword }) {
                Text("Sign in with password")
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundColor(Theme.brandSoft)
            }
            .padding(.top, Theme.Spacing.xs)
        }
    }
    
    private var emailOTPView: some View {
        VStack(spacing: Theme.Spacing.md) {
            VStack(alignment: .leading, spacing: Theme.Spacing.sm) {
                Text("Email")
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundColor(Theme.cream.opacity(0.8))
                
                TextField("you@example.com", text: $email)
                    .textFieldStyle(AuthTextFieldStyle())
                    .textContentType(.emailAddress)
                    #if canImport(UIKit)
                    .keyboardType(.emailAddress)
                    .autocapitalization(.none)
                    #endif
                    .autocorrectionDisabled()
            }
            
            Button(action: sendOTP) {
                if authManager.isLoading {
                    ProgressView()
                        .tint(Theme.brandInk)
                } else {
                    Text("Send verification code")
                }
            }
            .buttonStyle(PrimaryButtonStyle())
            .disabled(email.isEmpty || authManager.isLoading)
            
            Button(action: { mode = .options }) {
                Text("Back to options")
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundColor(Theme.sage)
            }
        }
    }
    
    private var verifyOTPView: some View {
        VStack(spacing: Theme.Spacing.md) {
            Text("Enter the 6-digit code sent to")
                .font(.system(size: 14))
                .foregroundColor(Theme.sage)
            
            Text(email)
                .font(.system(size: 14, weight: .semibold))
                .foregroundColor(Theme.cream)
            
            TextField("000000", text: $otpCode)
                .textFieldStyle(AuthTextFieldStyle())
                #if canImport(UIKit)
                .keyboardType(.numberPad)
                #endif
                .multilineTextAlignment(.center)
                .onChange(of: otpCode) { _, newValue in
                    otpCode = String(newValue.prefix(6)).filter { $0.isNumber }
                    if otpCode.count == 6 {
                        verifyOTP()
                    }
                }
            
            Button(action: verifyOTP) {
                if authManager.isLoading {
                    ProgressView()
                        .tint(Theme.brandInk)
                } else {
                    Text("Verify")
                }
            }
            .buttonStyle(PrimaryButtonStyle())
            .disabled(otpCode.count != 6 || authManager.isLoading)
            
            Button(action: { mode = .emailOTP }) {
                Text("Use a different email")
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundColor(Theme.sage)
            }
        }
    }
    
    private var emailPasswordView: some View {
        VStack(spacing: Theme.Spacing.md) {
            VStack(alignment: .leading, spacing: Theme.Spacing.sm) {
                Text("Email")
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundColor(Theme.cream.opacity(0.8))
                
                TextField("you@example.com", text: $email)
                    .textFieldStyle(AuthTextFieldStyle())
                    .textContentType(.emailAddress)
                    #if canImport(UIKit)
                    .keyboardType(.emailAddress)
                    .autocapitalization(.none)
                    #endif
                    .autocorrectionDisabled()
            }
            
            VStack(alignment: .leading, spacing: Theme.Spacing.sm) {
                Text("Password")
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundColor(Theme.cream.opacity(0.8))
                
                HStack {
                    if showPassword {
                        TextField("Password", text: $password)
                    } else {
                        SecureField("Password", text: $password)
                    }
                    
                    Button(action: { showPassword.toggle() }) {
                        Image(systemName: showPassword ? "eye.slash" : "eye")
                            .foregroundColor(Theme.sage)
                    }
                }
                .textFieldStyle(AuthTextFieldStyle())
                .textContentType(.password)
            }
            
            Button(action: signInWithPassword) {
                if authManager.isLoading {
                    ProgressView()
                        .tint(Theme.brandInk)
                } else {
                    Text("Sign in")
                }
            }
            .buttonStyle(PrimaryButtonStyle())
            .disabled(email.isEmpty || password.isEmpty || authManager.isLoading)
            
            Button(action: { mode = .options }) {
                Text("Back to options")
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundColor(Theme.sage)
            }
        }
    }
    
    private var footerSection: some View {
        VStack(spacing: Theme.Spacing.sm) {
            Text("3 free uses without signing in")
                .font(.system(size: 12))
                .foregroundColor(Theme.sage.opacity(0.6))
            
            Text("By signing in, you agree to our [Terms](https://textwingman.app/terms) and [Privacy Policy](https://textwingman.app/privacy)")
                .font(.system(size: 11))
                .foregroundColor(Theme.sage.opacity(0.5))
                .multilineTextAlignment(.center)
                .tint(Theme.brandSoft)
        }
        .padding(.top, Theme.Spacing.lg)
    }
    
    private func dividerWithText(_ text: String) -> some View {
        HStack {
            Rectangle()
                .fill(Color.white.opacity(0.1))
                .frame(height: 1)
            
            Text(text)
                .font(.system(size: 12, weight: .semibold))
                .foregroundColor(Theme.sage.opacity(0.6))
                .padding(.horizontal, Theme.Spacing.sm)
            
            Rectangle()
                .fill(Color.white.opacity(0.1))
                .frame(height: 1)
        }
    }
    
    private func errorBanner(_ message: String) -> some View {
        HStack {
            Image(systemName: "exclamationmark.triangle.fill")
                .foregroundColor(Theme.error)
            Text(message)
                .font(.system(size: 13))
                .foregroundColor(Theme.error)
        }
        .padding(Theme.Spacing.md)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.error.opacity(0.1))
        .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.md))
    }
    
    // MARK: - Actions
    
    private func handleAppleSignIn(_ result: Result<ASAuthorization, Error>) {
        switch result {
        case .success(let authorization):
            if let credential = authorization.credential as? ASAuthorizationAppleIDCredential {
                Task {
                    do {
                        try await authManager.signInWithApple(credential: credential)
                    } catch {
                        localError = error.localizedDescription
                    }
                }
            }
        case .failure(let error):
            if (error as NSError).code != ASAuthorizationError.canceled.rawValue {
                localError = error.localizedDescription
            }
        }
    }
    
    private func sendOTP() {
        localError = nil
        Task {
            do {
                try await authManager.sendOTP(email: email)
                mode = .verifyOTP
            } catch {
                localError = error.localizedDescription
            }
        }
    }
    
    private func verifyOTP() {
        localError = nil
        Task {
            do {
                try await authManager.verifyOTP(email: email, token: otpCode)
            } catch {
                localError = error.localizedDescription
            }
        }
    }
    
    private func signInWithPassword() {
        localError = nil
        Task {
            do {
                try await authManager.signInWithEmail(email: email, password: password)
            } catch {
                localError = error.localizedDescription
            }
        }
    }
}

// MARK: - Styles

struct AuthTextFieldStyle: TextFieldStyle {
    func _body(configuration: TextField<Self._Label>) -> some View {
        configuration
            .font(.system(size: 16))
            .foregroundColor(Theme.cream)
            .padding(14)
            .background(Color.black.opacity(0.4))
            .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.md))
            .overlay(
                RoundedRectangle(cornerRadius: Theme.Radius.md)
                    .stroke(Color.white.opacity(0.1), lineWidth: 1)
            )
    }
}

struct PrimaryButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 16, weight: .bold))
            .foregroundColor(Theme.brandInk)
            .frame(maxWidth: .infinity)
            .frame(height: 50)
            .background(configuration.isPressed ? Theme.brand.opacity(0.8) : Theme.brand)
            .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.lg))
    }
}

#Preview {
    SignInSheet(isPresented: .constant(true))
}
