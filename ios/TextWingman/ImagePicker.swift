import SwiftUI
import PhotosUI

#if canImport(UIKit)
import UIKit

/// Legacy UIKit-based image picker (kept for compatibility)
/// Prefer PhotosPicker from SwiftUI for new code
struct ImagePicker: UIViewControllerRepresentable {
    @Binding var image: UIImage?
    @Environment(\.dismiss) private var dismiss
    
    func makeUIViewController(context: Context) -> PHPickerViewController {
        var config = PHPickerConfiguration()
        config.filter = .images
        config.selectionLimit = 1
        
        let picker = PHPickerViewController(configuration: config)
        picker.delegate = context.coordinator
        return picker
    }
    
    func updateUIViewController(_ uiViewController: PHPickerViewController, context: Context) {}
    
    func makeCoordinator() -> Coordinator {
        Coordinator(self)
    }
    
    class Coordinator: NSObject, PHPickerViewControllerDelegate {
        let parent: ImagePicker
        
        init(_ parent: ImagePicker) {
            self.parent = parent
        }
        
        func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
            parent.dismiss()
            
            guard let provider = results.first?.itemProvider,
                  provider.canLoadObject(ofClass: UIImage.self) else {
                return
            }
            
            provider.loadObject(ofClass: UIImage.self) { [weak self] image, error in
                DispatchQueue.main.async {
                    self?.parent.image = image as? UIImage
                }
            }
        }
    }
}
#endif

// MARK: - Cross-Platform Clipboard Helper

enum ClipboardHelper {
    #if canImport(UIKit)
    static func copyToClipboard(_ text: String) {
        UIPasteboard.general.string = text
    }
    
    static func getClipboardString() -> String? {
        UIPasteboard.general.string
    }
    
    static func getClipboardImage() -> Data? {
        UIPasteboard.general.image?.pngData()
    }
    #elseif canImport(AppKit)
    static func copyToClipboard(_ text: String) {
        let pasteboard = NSPasteboard.general
        pasteboard.clearContents()
        pasteboard.setString(text, forType: .string)
    }
    
    static func getClipboardString() -> String? {
        NSPasteboard.general.string(forType: .string)
    }
    
    static func getClipboardImage() -> Data? {
        guard let items = NSPasteboard.general.pasteboardItems else { return nil }
        for item in items {
            if let data = item.data(forType: .png) {
                return data
            }
            if let data = item.data(forType: .tiff) {
                return data
            }
        }
        return nil
    }
    #endif
}
