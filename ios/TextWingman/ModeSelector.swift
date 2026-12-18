import SwiftUI

struct ModeSelector: View {
    @Binding var selectedMode: AppMode
    
    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: Theme.Spacing.sm) {
                ForEach(AppMode.allCases) { mode in
                    ModeButton(
                        mode: mode,
                        isSelected: selectedMode == mode,
                        action: { selectedMode = mode }
                    )
                }
            }
            .padding(.horizontal, Theme.Spacing.md)
        }
    }
}

private struct ModeButton: View {
    let mode: AppMode
    let isSelected: Bool
    let action: () -> Void
    
    var body: some View {
        Button(action: action) {
            HStack(spacing: Theme.Spacing.xs) {
                Image(systemName: mode.icon)
                    .font(.system(size: 14, weight: .semibold))
                Text(mode.label)
                    .font(.system(size: 14, weight: .semibold))
            }
            .foregroundColor(isSelected ? Theme.cream : Theme.sage)
            .padding(.horizontal, Theme.Spacing.md)
            .padding(.vertical, Theme.Spacing.sm)
            .background(
                isSelected 
                    ? Theme.brand.opacity(0.2) 
                    : Color.white.opacity(0.05)
            )
            .clipShape(Capsule())
            .overlay(
                Capsule()
                    .stroke(
                        isSelected ? Theme.brand.opacity(0.3) : Color.white.opacity(0.1),
                        lineWidth: 1
                    )
            )
        }
    }
}

struct ContextSelector: View {
    @Binding var selectedContext: RelationshipContext
    
    var body: some View {
        VStack(alignment: .leading, spacing: Theme.Spacing.sm) {
            Text("Who sent it?")
                .font(.system(size: 14, weight: .semibold))
                .foregroundColor(Theme.cream.opacity(0.8))
            
            HStack(spacing: 6) {
                ForEach(RelationshipContext.allCases) { context in
                    ContextButton(
                        context: context,
                        isSelected: selectedContext == context,
                        action: { selectedContext = context }
                    )
                }
            }
            .padding(4)
            .background(Color.black.opacity(0.3))
            .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.lg))
            .overlay(
                RoundedRectangle(cornerRadius: Theme.Radius.lg)
                    .stroke(Color.white.opacity(0.08), lineWidth: 1)
            )
        }
    }
}

private struct ContextButton: View {
    let context: RelationshipContext
    let isSelected: Bool
    let action: () -> Void
    
    var body: some View {
        Button(action: action) {
            Text(context.label)
                .font(.system(size: 14, weight: .semibold))
                .foregroundColor(isSelected ? Theme.cream : Theme.sage.opacity(0.7))
                .frame(maxWidth: .infinity)
                .frame(height: 40)
                .background(
                    isSelected 
                        ? Theme.brand.opacity(0.25) 
                        : Color.clear
                )
                .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.md))
        }
    }
}

#Preview {
    VStack(spacing: 32) {
        ModeSelector(selectedMode: .constant(.reply))
        ContextSelector(selectedContext: .constant(.crush))
    }
    .padding()
    .background(Theme.ink)
}
