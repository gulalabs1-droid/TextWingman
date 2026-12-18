import SwiftUI

struct PricingView: View {
    @Binding var isPresented: Bool
    @State private var selectedPlan: PricingPlan = .weekend
    
    private let benefits = [
        "Unlimited Coach replies, any time",
        "Deep Analysis: 6 options scored, best one picked",
        "Replies that learn how you text"
    ]
    
    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Spacer()
                Button(action: { isPresented = false }) {
                    Image(systemName: "xmark")
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundColor(Theme.sage)
                        .frame(width: 40, height: 40)
                        .background(Color.white.opacity(0.05))
                        .clipShape(Circle())
                }
            }
            .padding(.horizontal, Theme.Spacing.md)
            .padding(.top, Theme.Spacing.md)
            
            ScrollView {
                VStack(alignment: .leading, spacing: Theme.Spacing.lg) {
                    VStack(alignment: .leading, spacing: Theme.Spacing.sm) {
                        HStack {
                            Image(systemName: "crown.fill")
                                .font(.system(size: 20))
                                .foregroundColor(Theme.brandInk)
                                .frame(width: 44, height: 44)
                                .background(Theme.brand)
                                .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.lg))
                        }
                        
                        Text("You've used your free preview")
                            .font(.system(size: 22, weight: .heavy))
                            .foregroundColor(Theme.cream)
                        
                        Text("Get three reply options and continued coaching.")
                            .font(.system(size: 15))
                            .foregroundColor(Theme.sage)
                    }
                    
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
                    
                    VStack(spacing: Theme.Spacing.sm) {
                        PlanTile(
                            plan: .weekend,
                            isSelected: selectedPlan.id == "weekend",
                            onSelect: { selectedPlan = .weekend }
                        )
                        
                        HStack(spacing: Theme.Spacing.sm) {
                            PlanTile(
                                plan: .annual,
                                isSelected: selectedPlan.id == "annual",
                                onSelect: { selectedPlan = .annual }
                            )
                            
                            PlanTile(
                                plan: .monthly,
                                isSelected: selectedPlan.id == "monthly",
                                onSelect: { selectedPlan = .monthly }
                            )
                        }
                    }
                    
                    Button(action: handleCheckout) {
                        Text(checkoutButtonText)
                            .primaryButtonStyle()
                    }
                    
                    Text(selectedPlan.id == "weekend" ? "One payment · Stripe Checkout" : "Renews automatically · Cancel anytime · Stripe Checkout")
                        .font(.system(size: 11))
                        .foregroundColor(Theme.sage.opacity(0.8))
                        .frame(maxWidth: .infinity)
                        .multilineTextAlignment(.center)
                    
                    Text("Your preview does not reset. Saving your conversation is still free.")
                        .font(.system(size: 12))
                        .foregroundColor(Theme.sage)
                        .padding(.top, Theme.Spacing.sm)
                        .padding(.vertical, Theme.Spacing.md)
                        .frame(maxWidth: .infinity)
                        .overlay(
                            Rectangle()
                                .frame(height: 1)
                                .foregroundColor(Theme.line),
                            alignment: .top
                        )
                }
                .padding(Theme.Spacing.lg)
            }
        }
        .background(Theme.panel)
    }
    
    private var checkoutButtonText: String {
        switch selectedPlan.id {
        case "weekend":
            return "Continue for $3.99"
        case "annual":
            return "Continue with Annual"
        default:
            return "Continue with Monthly"
        }
    }
    
    private func handleCheckout() {
        if let url = URL(string: "https://textwingman.app/pricing?plan=\(selectedPlan.id)") {
            UIApplication.shared.open(url)
        }
    }
}

private struct PlanTile: View {
    let plan: PricingPlan
    let isSelected: Bool
    let onSelect: () -> Void
    
    var body: some View {
        Button(action: onSelect) {
            VStack(alignment: .leading, spacing: 4) {
                if let badge = plan.badge {
                    Text(badge)
                        .font(.system(size: 9, weight: .heavy))
                        .foregroundColor(Theme.brandInk)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 4)
                        .background(Theme.brand)
                        .clipShape(Capsule())
                        .offset(y: -4)
                }
                
                HStack {
                    Text(plan.name)
                        .font(.system(size: 14, weight: .bold))
                        .foregroundColor(Theme.cream)
                    
                    Spacer()
                    
                    Circle()
                        .stroke(isSelected ? Theme.brand : Theme.line, lineWidth: 2)
                        .frame(width: 20, height: 20)
                        .overlay(
                            Circle()
                                .fill(isSelected ? Theme.brand : Color.clear)
                                .frame(width: 12, height: 12)
                        )
                }
                
                Text(plan.price)
                    .font(.system(size: 18, weight: .heavy))
                    .foregroundColor(Theme.cream)
                
                Text(plan.detail)
                    .font(.system(size: 11, weight: .semibold))
                    .foregroundColor(Theme.sage)
            }
            .padding(14)
            .background(isSelected ? Theme.brand.opacity(0.1) : Color.white.opacity(0.03))
            .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.lg))
            .overlay(
                RoundedRectangle(cornerRadius: Theme.Radius.lg)
                    .stroke(isSelected ? Theme.brand : Theme.line, lineWidth: 1)
            )
        }
    }
}

#Preview {
    PricingView(isPresented: .constant(true))
}
