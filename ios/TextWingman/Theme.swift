import SwiftUI

enum Theme {
    static let ink = Color(red: 16/255, green: 11/255, blue: 28/255)
    static let panel = Color(red: 29/255, green: 21/255, blue: 46/255)
    static let raised = Color(red: 39/255, green: 28/255, blue: 58/255)
    static let line = Color(red: 72/255, green: 53/255, blue: 87/255)
    static let cream = Color(red: 252/255, green: 248/255, blue: 255/255)
    static let sage = Color(red: 199/255, green: 186/255, blue: 216/255)
    
    static let brand = Color(red: 208/255, green: 167/255, blue: 255/255)
    static let brandSoft = Color(red: 235/255, green: 214/255, blue: 255/255)
    static let brandInk = Color(red: 34/255, green: 13/255, blue: 55/255)
    
    static let success = Color(red: 110/255, green: 231/255, blue: 183/255)
    static let warning = Color(red: 251/255, green: 191/255, blue: 36/255)
    static let error = Color(red: 248/255, green: 113/255, blue: 113/255)
    
    enum Spacing {
        static let xs: CGFloat = 4
        static let sm: CGFloat = 8
        static let md: CGFloat = 16
        static let lg: CGFloat = 24
        static let xl: CGFloat = 32
    }
    
    enum Radius {
        static let sm: CGFloat = 8
        static let md: CGFloat = 12
        static let lg: CGFloat = 16
        static let xl: CGFloat = 24
    }
}

extension View {
    func cardStyle() -> some View {
        self
            .padding(Theme.Spacing.md)
            .background(Color.white.opacity(0.04))
            .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.xl))
            .overlay(
                RoundedRectangle(cornerRadius: Theme.Radius.xl)
                    .stroke(Color.white.opacity(0.08), lineWidth: 1)
            )
    }
    
    func primaryButtonStyle() -> some View {
        self
            .font(.system(size: 15, weight: .heavy))
            .foregroundColor(Theme.brandInk)
            .frame(maxWidth: .infinity)
            .frame(height: 52)
            .background(Theme.brand)
            .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.lg))
    }
    
    func secondaryButtonStyle() -> some View {
        self
            .font(.system(size: 14, weight: .semibold))
            .foregroundColor(Theme.cream.opacity(0.8))
            .frame(maxWidth: .infinity)
            .frame(height: 52)
            .background(Color.white.opacity(0.05))
            .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.lg))
            .overlay(
                RoundedRectangle(cornerRadius: Theme.Radius.lg)
                    .stroke(Color.white.opacity(0.1), lineWidth: 1)
            )
    }
}
