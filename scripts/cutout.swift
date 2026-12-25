// 去背：用 macOS 內建 Vision，不花 API 費用。
// 用法：cutout <輸入圖> <輸出.png> [<輸入圖> <輸出.png> ...]
import AppKit
import CoreImage
import Vision

let context = CIContext()
let args = Array(CommandLine.arguments.dropFirst())
guard !args.isEmpty, args.count % 2 == 0 else {
  FileHandle.standardError.write(Data("用法：cutout <in> <out.png> ...\n".utf8))
  exit(2)
}

func cutout(_ input: String, _ output: String) throws {
  guard let image = CIImage(contentsOf: URL(fileURLWithPath: input)) else {
    throw NSError(domain: "cutout", code: 1, userInfo: [NSLocalizedDescriptionKey: "讀不到圖片"])
  }
  let handler = VNImageRequestHandler(ciImage: image)
  let request = VNGenerateForegroundInstanceMaskRequest()
  try handler.perform([request])
  guard let result = request.results?.first else {
    throw NSError(domain: "cutout", code: 2, userInfo: [NSLocalizedDescriptionKey: "找不到前景"])
  }
  let buffer = try result.generateMaskedImage(
    ofInstances: result.allInstances, from: handler, croppedToInstancesExtent: true)
  try context.writePNGRepresentation(
    of: CIImage(cvPixelBuffer: buffer), to: URL(fileURLWithPath: output),
    format: .RGBA8, colorSpace: CGColorSpace(name: CGColorSpace.sRGB)!)
}

var failed = false
for i in stride(from: 0, to: args.count, by: 2) {
  do { try cutout(args[i], args[i + 1]) } catch {
    failed = true
    FileHandle.standardError.write(Data("\(args[i]): \(error.localizedDescription)\n".utf8))
  }
}
exit(failed ? 1 : 0)
