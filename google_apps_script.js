/**
 * =========================================================================================
 * PID VFX - GOOGLE APPS SCRIPT WEBHOOK (BẢO MẬT PHÍA MÁY CHỦ GOOGLE)
 * =========================================================================================
 * 
 * BẢO MẬT: Mật khẩu quản trị được lưu TRỰC TIẾP TẠI ĐÂY (trên máy chủ Google).
 * Người ngoài F12 hoặc xem mã nguồn trang web KHÔNG THỂ xem được file này.
 * Bất kỳ ai không có mật khẩu này đều BỊ CHẶN không thể lưu/ghi đè dữ liệu lên Google Drive.
 * =========================================================================================
 */

// Đặt mật khẩu bí mật của bạn tại đây (Bạn có thể đổi mật khẩu bất kỳ lúc nào)
const ADMIN_SECRET_KEY = "pidvfx2026";

const DATA_FILENAME = "pidvfx_data.json";

function getOrCreateDataFile() {
  const files = DriveApp.getFilesByName(DATA_FILENAME);
  if (files.hasNext()) {
    return files.next();
  }
  // Tạo mới file nếu chưa có
  const defaultData = {
    "projects": [],
    "movies": [],
    "settings": {
      "updatedAt": new Date().toISOString()
    }
  };
  return DriveApp.createFile(DATA_FILENAME, JSON.stringify(defaultData, null, 2), MimeType.PLAIN_TEXT);
}

// 1. GET: Lấy dữ liệu công khai cho website HOẶC xác thực mật khẩu
function doGet(e) {
  try {
    const action = e && e.parameter && e.parameter.action;
    const clientKey = e && e.parameter && e.parameter.key;

    // Nếu là yêu cầu xác thực đăng nhập từ Admin CMS
    if (action === "verify") {
      if (clientKey === ADMIN_SECRET_KEY) {
        return ContentService.createTextOutput(JSON.stringify({
          success: true,
          authenticated: true,
          message: "Xác thực mật khẩu thành công!"
        })).setMimeType(ContentService.MimeType.JSON);
      } else {
        return ContentService.createTextOutput(JSON.stringify({
          success: false,
          authenticated: false,
          error: "Mật khẩu quản trị không chính xác!"
        })).setMimeType(ContentService.MimeType.JSON);
      }
    }

    // Mặc định: Trả về dữ liệu JSON công khai cho website xem video/ảnh
    const file = getOrCreateDataFile();
    const content = file.getBlob().getDataAsString("UTF-8");
    
    return ContentService.createTextOutput(content)
      .setMimeType(ContentService.MimeType.JSON);
  } catch (error) {
    const errObj = {
      success: false,
      error: error.toString()
    };
    return ContentService.createTextOutput(JSON.stringify(errObj))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

// 2. POST: Nhận dữ liệu từ Admin và BẮT BUỘC kiểm tra mật khẩu trước khi ghi vào Drive
function doPost(e) {
  try {
    let payload = "";
    if (e && e.postData && e.postData.contents) {
      payload = e.postData.contents;
    } else {
      throw new Error("Dữ liệu rỗng (Empty payload)");
    }

    const requestData = JSON.parse(payload);

    // =====================================================================
    // BẢO MẬT: Kiểm tra Secret Key từ máy khách gửi lên
    // =====================================================================
    const clientKey = requestData.secretKey;
    if (clientKey !== ADMIN_SECRET_KEY) {
      const forbiddenResponse = {
        success: false,
        error: "Từ chối truy cập (403 Forbidden): Mật khẩu quản trị không hợp lệ! Mọi thay đổi bị hủy bỏ."
      };
      return ContentService.createTextOutput(JSON.stringify(forbiddenResponse))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // Nếu mật khẩu đúng, tiến hành lưu dữ liệu
    const siteData = requestData.data || requestData;
    delete siteData.secretKey; // Không lưu key vào file data
    siteData.lastUpdated = new Date().toISOString();

    const file = getOrCreateDataFile();
    file.setContent(JSON.stringify(siteData, null, 2));

    const response = {
      success: true,
      message: "Dữ liệu đã được lưu an toàn vào Google Drive của bạn!",
      timestamp: siteData.lastUpdated,
      projectsCount: (siteData.projects || []).length,
      moviesCount: (siteData.movies || []).length
    };

    return ContentService.createTextOutput(JSON.stringify(response))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (error) {
    const response = {
      success: false,
      error: error.toString()
    };
    return ContentService.createTextOutput(JSON.stringify(response))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
