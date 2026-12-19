import SwiftUI
import StoreKit

struct PaywallView: View {
    @Binding var isPresented: Bool
    @ObservedObject private var storeManager = StoreManager.shared
    @ObservedObject private var authManager = AuthManager.shared
    
    @State private var selectedProductID: String = StoreManager.proAnnualID
    @State private var isPurchasing = false
    @State private var showSignIn = false
    
    private let benefits = [
        "Unlimited Coach replies, any time",
        "Deep Analysis: 3 options per message",
        "Saved conversation history",
        "Sync across iPhone, iPad, and Mac"
    ]
    
    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: Theme.Spacing.lg) {
                    headerSection
                    benefitsSection
                    productsSection
                    
                    if let error = storeManager.error {
                        errorBanner(error)
                    }
                    
                    purchaseButton
                    legalSection
                    restoreSection
                }
                .padding(Theme.Spacing.lg)
            }
            .background(Theme.panel.ignoresSafeArea())
            #if canImport(UIKit)
            .navigationBarTitleDisplayMode(.inline)
            #endif
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(action: { isPresented = false }) {
                        Image(systemName: "xmark")
                            .font(.system(size: 16, weight: .semibold))
                            .foregroundColor(Theme.sage)
                    }
                }
            }
        }
        .sheet(isPresented: $showSignIn) {
            SignInSheet(isPresented: $showSignIn)
        }
    }
    
    private var headerSection: some View {
        VStack(spacing: Theme.Spacing.md) {
            HStack {
                Image(systemName: "crown.fill")
                    .font(.system(size: 20))
                    .foregroundColor(Theme.brandInk)
                    .frame(width: 44, height: 44)
                    .background(Theme.brand)
                    .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.lg))
            }
            
            Text("Upgrade to Pro")
                .font(.system(size: 24, weight: .heavy))
                .foregroundColor(Theme.cream)
            
            Text("3 free uses per 24 hours. Upgrade for unlimited access.")
                .font(.system(size: 15))
                .foregroundColor(Theme.sage)
                .multilineTextAlignment(.center)
        }
    }
    
    private var benefitsSection: some View {
        VStack(alignment: .leading, spacing: Theme.Spacing.sm) {
            ForEach(benefits, id: \.self) { benefit in
                HStack(alignment: .top, spacing: 10) {
                    Image(systemName: "checkmark")
                        .font(.system(size: 12, weight: .bold))
                        .foregroundColor(Theme.brand)
                        .frame(width: 16, height: 16)
                    
                    Text(benefit)
                        .font(.system(size: 14))
                        .foregroundColor(Theme.cream.opacity(0.9))
                }
            }
        }
        .padding(Theme.Spacing.md)
        .cardStyle()
    }
    
    private var productsSection: some View {
        VStack(spacing: Theme.Spacing.sm) {
            // 7-Day Pass
            if let pass7 = storeManager.pass7Product {
                ProductTile(
                    product: pass7,
                    title: "7-Day Pass",
                    subtitle: "One-time purchase · No renewal",
                    isSelected: selectedProductID == pass7.id,
                    badge: nil,
                    onSelect: { selectedProductID = pass7.id }
                )
            }
            
            // Annual (Best Value)
            if let annual = storeManager.annualProduct {
                ProductTile(
                    product: annual,
                    title: "Pro Annual",
                    subtitle: annual.localizedPricePerMonth.map { "\($0)/mo equivalent" } ?? "Billed annually",
                    isSelected: selectedProductID == annual.id,
                    badge: "BEST VALUE",
                    onSelect: { selectedProductID = annual.id }
                )
            }
            
            // Monthly
            if let monthly = storeManager.monthlyProduct {
                let subtitle = monthly.hasIntroductoryOffer
                    ? "\(monthly.introductoryOfferPrice ?? "") first month, then \(monthly.displayPrice)/mo"
                    : "Billed monthly · Cancel anytime"
                
                ProductTile(
                    product: monthly,
                    title: "Pro Monthly",
                    subtitle: subtitle,
                    isSelected: selectedProductID == monthly.id,
                    badge: monthly.hasIntroductoryOffer ? "INTRO OFFER" : nil,
                    onSelect: { selectedProductID = monthly.id }
                )
            }
            
            if storeManager.products.isEmpty && !storeManager.isLoading {
                Text("Unable to load products. Please try again later.")
                    .font(.system(size: 14))
                    .foregroundColor(Theme.sage)
                    .padding()
            }
        }
    }
    
    private var purchaseButton: some View {
        Button(action: purchase) {
            HStack {
                if isPurchasing || storeManager.isLoading {
                    ProgressView()
                        .tint(Theme.brandInk)
                } else {
                    Text(purchaseButtonText)
                        .font(.system(size: 16, weight: .heavy))
                }
            }
            .foregroundColor(Theme.brandInk)
            .frame(maxWidth: .infinity)
            .frame(height: 52)
            .background(Theme.brand)
            .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.lg))
        }
        .disabled(isPurchasing || storeManager.isLoading || selectedProduct == nil)
    }
    
    private var purchaseButtonText: String {
        guard let product = selectedProduct else { return "Select a plan" }
        return "Continue for \(product.displayPrice)"
    }
    
    private var selectedProduct: Product? {
        storeManager.product(for: selectedProductID)
    }
    
    private var legalSection: some View {
        VStack(spacing: Theme.Spacing.sm) {
            if selectedProductID != StoreManager.pass7ID {
                Text("Subscription auto-renews. Cancel anytime in Settings > Apple ID > Subscriptions at least 24 hours before the renewal date.")
                    .font(.system(size: 11))
                    .foregroundColor(Theme.sage.opacity(0.7))
                    .multilineTextAlignment(.center)
            }
            
            HStack(spacing: Theme.Spacing.md) {
                Link("Terms of Service", destination: URL(string: "https://textwingman.app/terms")!)
                    .font(.system(size: 12, weight: .semibold))
                    .foregroundColor(Theme.brandSoft)
                
                Text("·")
                    .foregroundColor(Theme.sage.opacity(0.5))
                
                Link("Privacy Policy", destination: URL(string: "https://textwingman.app/privacy")!)
                    .font(.system(size: 12, weight: .semibold))
                    .foregroundColor(Theme.brandSoft)
            }
        }
    }
    
    private var restoreSection: some View {
        Button(action: restore) {
            Text("Restore Purchases")
                .font(.system(size: 14, weight: .semibold))
                .foregroundColor(Theme.sage)
        }
        .padding(.top, Theme.Spacing.sm)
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
    
    private func purchase() {
        guard let product = selectedProduct else { return }
        
        // Require sign-in for purchases to sync entitlements
        if !authManager.isAuthenticated {
            showSignIn = true
            return
        }
        
        isPurchasing = true
        Task {
            do {
                _ = try await storeManager.purchase(product)
                isPresented = false
            } catch {
                // Error is handled by StoreManager
            }
            isPurchasing = false
        }
    }
    
    private func restore() {
        Task {
            await storeManager.restorePurchases()
            if storeManager.isPro {
                isPresented = false
            }
        }
    }
}

// MARK: - Product Tile

private struct ProductTile: View {
    let product: Product
    let title: String
    let subtitle: String
    let isSelected: Bool
    let badge: String?
    let onSelect: () -> Void
    
    var body: some View {
        Button(action: onSelect) {
            VStack(alignment: .leading, spacing: 6) {
                if let badge = badge {
                    Text(badge)
                        .font(.system(size: 9, weight: .heavy))
                        .foregroundColor(Theme.brandInk)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 4)
                        .background(Theme.brand)
                        .clipShape(Capsule())
                }
                
                HStack {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(title)
                            .font(.system(size: 16, weight: .bold))
                            .foregroundColor(Theme.cream)
                        
                        Text(subtitle)
                            .font(.system(size: 12))
                            .foregroundColor(Theme.sage)
                    }
                    
                    Spacer()
                    
                    VStack(alignment: .trailing, spacing: 2) {
                        Text(product.displayPrice)
                            .font(.system(size: 18, weight: .heavy))
                            .foregroundColor(Theme.cream)
                        
                        if product.subscription != nil {
                            Text("/ \(product.subscriptionPeriodText)")
                                .font(.system(size: 11))
                                .foregroundColor(Theme.sage)
                        }
                    }
                    
                    Circle()
                        .stroke(isSelected ? Theme.brand : Theme.line, lineWidth: 2)
                        .frame(width: 22, height: 22)
                        .overlay(
                            Circle()
                                .fill(isSelected ? Theme.brand : Color.clear)
                                .frame(width: 14, height: 14)
                        )
                        .padding(.leading, 8)
                }
            }
            .padding(Theme.Spacing.md)
            .background(isSelected ? Theme.brand.opacity(0.1) : Color.white.opacity(0.03))
            .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.lg))
            .overlay(
                RoundedRectangle(cornerRadius: Theme.Radius.lg)
                    .stroke(isSelected ? Theme.brand : Theme.line, lineWidth: 1)
            )
        }
    }
}

// MARK: - Standalone Pro Tab

struct ProTab: View {
    @ObservedObject private var storeManager = StoreManager.shared
    @State private var showPaywall = false
    
    var body: some View {
        ScrollView {
            VStack(spacing: Theme.Spacing.xl) {
                headerSection
                featuresSection
                
                if storeManager.isPro {
                    activeSubscriptionSection
                } else {
                    pricingPreviewSection
                }
                
                Spacer(minLength: 50)
            }
            .padding(.horizontal, Theme.Spacing.md)
        }
        .background(Theme.ink.ignoresSafeArea())
        .sheet(isPresented: $showPaywall) {
            PaywallView(isPresented: $showPaywall)
                .presentationDetents([.large])
        }
    }
    
    private var headerSection: some View {
        VStack(spacing: Theme.Spacing.sm) {
            Image(systemName: "crown.fill")
                .font(.system(size: 40))
                .foregroundColor(Theme.brand)
            
            Text("Text Wingman Pro")
                .font(.system(size: 24, weight: .heavy))
                .foregroundColor(Theme.cream)
            
            Text(storeManager.isPro ? "You have Pro access" : "Unlimited replies, coaching, and more")
                .font(.system(size: 15))
                .foregroundColor(Theme.sage)
        }
        .padding(.top, Theme.Spacing.xl)
    }
    
    private var featuresSection: some View {
        VStack(alignment: .leading, spacing: Theme.Spacing.md) {
            FeatureRow(icon: "infinity", text: "Unlimited replies and Coach Mode")
            FeatureRow(icon: "clock.arrow.circlepath", text: "Saved conversation history")
            FeatureRow(icon: "sparkles", text: "3 reply options per message")
            FeatureRow(icon: "hand.raised", text: "You review and send every reply")
        }
        .padding(Theme.Spacing.lg)
        .cardStyle()
    }
    
    private var activeSubscriptionSection: some View {
        VStack(spacing: Theme.Spacing.md) {
            HStack {
                Image(systemName: "checkmark.seal.fill")
                    .foregroundColor(Theme.success)
                Text("Pro Active")
                    .font(.system(size: 16, weight: .bold))
                    .foregroundColor(Theme.cream)
            }
            .padding(Theme.Spacing.md)
            .frame(maxWidth: .infinity)
            .background(Theme.success.opacity(0.1))
            .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.lg))
            
            Text("Manage your subscription in Settings > Apple ID > Subscriptions")
                .font(.system(size: 12))
                .foregroundColor(Theme.sage)
                .multilineTextAlignment(.center)
        }
    }
    
    private var pricingPreviewSection: some View {
        VStack(spacing: Theme.Spacing.md) {
            if let annual = storeManager.annualProduct {
                PricingPreviewCard(
                    title: "Pro Annual",
                    price: annual.displayPrice,
                    period: "/year",
                    detail: annual.localizedPricePerMonth.map { "\($0)/mo equivalent" } ?? "Best value",
                    isPopular: true
                )
            }
            
            if let monthly = storeManager.monthlyProduct {
                PricingPreviewCard(
                    title: "Pro Monthly",
                    price: monthly.displayPrice,
                    period: "/month",
                    detail: monthly.hasIntroductoryOffer ? "\(monthly.introductoryOfferPrice ?? "") first month" : "Cancel anytime",
                    isPopular: false
                )
            }
            
            if let pass7 = storeManager.pass7Product {
                PricingPreviewCard(
                    title: "7-Day Pass",
                    price: pass7.displayPrice,
                    period: "once",
                    detail: "No renewal · Access for 7 days",
                    isPopular: false
                )
            }
            
            Button(action: { showPaywall = true }) {
                Text("View Plans")
                    .primaryButtonStyle()
            }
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

private struct PricingPreviewCard: View {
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
                    .font(.system(size: 24, weight: .heavy))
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

#Preview {
    PaywallView(isPresented: .constant(true))
}
