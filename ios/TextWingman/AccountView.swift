import SwiftUI

struct AccountView: View {
    @ObservedObject private var authManager = AuthManager.shared
    @ObservedObject private var storeManager = StoreManager.shared
    @ObservedObject private var usageManager = UsageManager.shared
    
    @State private var showSignIn = false
    @State private var showDeleteConfirmation = false
    @State private var isDeleting = false
    @State private var deleteError: String?
    
    var body: some View {
        ScrollView {
            VStack(spacing: Theme.Spacing.lg) {
                if authManager.isAuthenticated {
                    signedInSection
                } else {
                    signedOutSection
                }
                
                usageSection
                subscriptionSection
                aboutSection
                
                if authManager.isAuthenticated {
                    dangerZoneSection
                }
                
                Spacer(minLength: 50)
            }
            .padding(.horizontal, Theme.Spacing.md)
            .padding(.top, Theme.Spacing.md)
        }
        .background(Theme.ink.ignoresSafeArea())
        .sheet(isPresented: $showSignIn) {
            SignInSheet(isPresented: $showSignIn)
        }
        .alert("Delete Account", isPresented: $showDeleteConfirmation) {
            Button("Cancel", role: .cancel) { }
            Button("Delete", role: .destructive) {
                deleteAccount()
            }
        } message: {
            Text("This will permanently delete your account and all associated data. This action cannot be undone.")
        }
        .alert("Error", isPresented: .constant(deleteError != nil)) {
            Button("OK") { deleteError = nil }
        } message: {
            Text(deleteError ?? "")
        }
    }
    
    private var signedInSection: some View {
        VStack(spacing: Theme.Spacing.md) {
            VStack(spacing: Theme.Spacing.sm) {
                Image(systemName: "person.circle.fill")
                    .font(.system(size: 48))
                    .foregroundColor(Theme.brand)
                
                if let email = authManager.user?.email {
                    Text(email)
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundColor(Theme.cream)
                }
                
                if storeManager.isPro {
                    HStack(spacing: 6) {
                        Image(systemName: "crown.fill")
                            .font(.system(size: 12))
                        Text("Pro")
                            .font(.system(size: 14, weight: .bold))
                    }
                    .foregroundColor(Theme.brand)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 6)
                    .background(Theme.brand.opacity(0.15))
                    .clipShape(Capsule())
                }
            }
            .padding(.vertical, Theme.Spacing.lg)
            
            Button(action: { authManager.signOut() }) {
                HStack {
                    Image(systemName: "rectangle.portrait.and.arrow.right")
                    Text("Sign Out")
                }
                .font(.system(size: 15, weight: .semibold))
                .foregroundColor(Theme.cream)
                .frame(maxWidth: .infinity)
                .frame(height: 48)
                .background(Color.white.opacity(0.08))
                .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.lg))
            }
        }
        .cardStyle()
    }
    
    private var signedOutSection: some View {
        VStack(spacing: Theme.Spacing.md) {
            VStack(spacing: Theme.Spacing.sm) {
                Image(systemName: "person.circle")
                    .font(.system(size: 48))
                    .foregroundColor(Theme.sage.opacity(0.5))
                
                Text("Not signed in")
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundColor(Theme.cream)
                
                Text("Sign in to save your conversations and sync across devices")
                    .font(.system(size: 14))
                    .foregroundColor(Theme.sage)
                    .multilineTextAlignment(.center)
            }
            .padding(.vertical, Theme.Spacing.lg)
            
            Button(action: { showSignIn = true }) {
                Text("Sign In")
                    .primaryButtonStyle()
            }
        }
        .cardStyle()
    }
    
    private var usageSection: some View {
        VStack(alignment: .leading, spacing: Theme.Spacing.md) {
            Text("USAGE")
                .font(.system(size: 11, weight: .heavy))
                .tracking(1.5)
                .foregroundColor(Theme.sage.opacity(0.6))
            
            if storeManager.isPro || usageManager.isPro {
                HStack {
                    Image(systemName: "infinity")
                        .foregroundColor(Theme.brand)
                    Text("Unlimited replies")
                        .font(.system(size: 15))
                        .foregroundColor(Theme.cream)
                    Spacer()
                }
            } else {
                HStack {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("\(usageManager.remaining) of 3 free uses remaining")
                            .font(.system(size: 15))
                            .foregroundColor(Theme.cream)
                        
                        Text("Resets every 24 hours")
                            .font(.system(size: 12))
                            .foregroundColor(Theme.sage)
                    }
                    Spacer()
                }
                
                ProgressView(value: Double(3 - usageManager.remaining), total: 3)
                    .tint(Theme.brand)
            }
        }
        .padding(Theme.Spacing.md)
        .cardStyle()
    }
    
    private var subscriptionSection: some View {
        VStack(alignment: .leading, spacing: Theme.Spacing.md) {
            Text("SUBSCRIPTION")
                .font(.system(size: 11, weight: .heavy))
                .tracking(1.5)
                .foregroundColor(Theme.sage.opacity(0.6))
            
            if storeManager.isPro {
                HStack {
                    VStack(alignment: .leading, spacing: 4) {
                        HStack(spacing: 6) {
                            Image(systemName: "checkmark.seal.fill")
                                .foregroundColor(Theme.success)
                            Text("Pro Active")
                                .font(.system(size: 15, weight: .semibold))
                                .foregroundColor(Theme.cream)
                        }
                        
                        Text("Manage in Settings > Apple ID > Subscriptions")
                            .font(.system(size: 12))
                            .foregroundColor(Theme.sage)
                    }
                    Spacer()
                }
            } else {
                HStack {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Free Plan")
                            .font(.system(size: 15, weight: .semibold))
                            .foregroundColor(Theme.cream)
                        
                        Text("3 uses per 24 hours")
                            .font(.system(size: 12))
                            .foregroundColor(Theme.sage)
                    }
                    Spacer()
                }
            }
            
            Button(action: restorePurchases) {
                HStack {
                    Image(systemName: "arrow.clockwise")
                    Text("Restore Purchases")
                }
                .font(.system(size: 14, weight: .semibold))
                .foregroundColor(Theme.brandSoft)
            }
        }
        .padding(Theme.Spacing.md)
        .cardStyle()
    }
    
    private var aboutSection: some View {
        VStack(alignment: .leading, spacing: Theme.Spacing.md) {
            Text("ABOUT")
                .font(.system(size: 11, weight: .heavy))
                .tracking(1.5)
                .foregroundColor(Theme.sage.opacity(0.6))
            
            LinkRow(icon: "globe", title: "Visit textwingman.app", url: "https://textwingman.app")
            LinkRow(icon: "lock.shield", title: "Privacy Policy", url: "https://textwingman.app/privacy")
            LinkRow(icon: "doc.text", title: "Terms of Service", url: "https://textwingman.app/terms")
            
            HStack {
                Text("Version")
                    .font(.system(size: 14))
                    .foregroundColor(Theme.sage)
                Spacer()
                Text(Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1.0")
                    .font(.system(size: 14))
                    .foregroundColor(Theme.sage.opacity(0.6))
            }
            
            Text("by Gula Labs")
                .font(.system(size: 12))
                .foregroundColor(Theme.sage.opacity(0.5))
                .frame(maxWidth: .infinity)
        }
        .padding(Theme.Spacing.md)
        .cardStyle()
    }
    
    private var dangerZoneSection: some View {
        VStack(alignment: .leading, spacing: Theme.Spacing.md) {
            Text("DANGER ZONE")
                .font(.system(size: 11, weight: .heavy))
                .tracking(1.5)
                .foregroundColor(Theme.error.opacity(0.8))
            
            Button(action: { showDeleteConfirmation = true }) {
                HStack {
                    if isDeleting {
                        ProgressView()
                            .tint(Theme.error)
                    } else {
                        Image(systemName: "trash")
                        Text("Delete Account")
                    }
                }
                .font(.system(size: 15, weight: .semibold))
                .foregroundColor(Theme.error)
                .frame(maxWidth: .infinity)
                .frame(height: 48)
                .background(Theme.error.opacity(0.1))
                .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.lg))
                .overlay(
                    RoundedRectangle(cornerRadius: Theme.Radius.lg)
                        .stroke(Theme.error.opacity(0.3), lineWidth: 1)
                )
            }
            .disabled(isDeleting)
            
            Text("This permanently deletes your account and all data.")
                .font(.system(size: 12))
                .foregroundColor(Theme.sage.opacity(0.6))
        }
        .padding(Theme.Spacing.md)
        .cardStyle()
    }
    
    // MARK: - Actions
    
    private func restorePurchases() {
        Task {
            await storeManager.restorePurchases()
        }
    }
    
    private func deleteAccount() {
        guard let token = authManager.accessToken else {
            deleteError = "Not authenticated"
            return
        }
        
        isDeleting = true
        
        Task {
            let url = URL(string: "https://textwingman.app/api/account/delete")!
            var request = URLRequest(url: url)
            request.httpMethod = "DELETE"
            request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
            
            do {
                let (data, response) = try await URLSession.shared.data(for: request)
                
                guard let httpResponse = response as? HTTPURLResponse else {
                    deleteError = "Invalid response"
                    isDeleting = false
                    return
                }
                
                if httpResponse.statusCode == 200 {
                    authManager.signOut()
                } else {
                    if let errorResponse = try? JSONDecoder().decode([String: String].self, from: data),
                       let errorMessage = errorResponse["error"] {
                        deleteError = errorMessage
                    } else {
                        deleteError = "Failed to delete account"
                    }
                }
            } catch {
                deleteError = error.localizedDescription
            }
            
            isDeleting = false
        }
    }
}

private struct LinkRow: View {
    let icon: String
    let title: String
    let url: String
    
    @Environment(\.openURL) private var openURL
    
    var body: some View {
        Button(action: { 
            if let linkURL = URL(string: url) {
                openURL(linkURL)
            }
        }) {
            HStack {
                Image(systemName: icon)
                    .font(.system(size: 14))
                    .foregroundColor(Theme.sage)
                    .frame(width: 24)
                
                Text(title)
                    .font(.system(size: 14))
                    .foregroundColor(Theme.cream)
                
                Spacer()
                
                Image(systemName: "arrow.up.right")
                    .font(.system(size: 12))
                    .foregroundColor(Theme.sage.opacity(0.5))
            }
        }
    }
}

#Preview {
    AccountView()
}
