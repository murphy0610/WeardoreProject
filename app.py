from flask import Flask, request, jsonify
import os
import torch
import torch.nn as nn
import numpy as np
from PIL import Image
from torchvision import transforms
import json
from flask_cors import CORS
from openai import OpenAI

client=OpenAI()

# 路徑設定
BASE_DIR=os.path.dirname(os.path.abspath(__file__)) # 取得目前程式所在資料夾路徑，方便做相對路徑操作
PUBLIC_DIR=os.path.join(BASE_DIR,"public")
UPLOAD_FOLDER=os.path.join(BASE_DIR,"upload") # 指定上傳圖片要存放的資料夾
os.makedirs(UPLOAD_FOLDER,exist_ok=True) # 如果資料夾不存在就建立
# ============================

 
# 初始化flask
app = Flask(__name__, static_folder=PUBLIC_DIR, static_url_path='')
CORS(app)

@app.route("/")
def home():
    return app.send_static_file('index.html')
# ============================


# 讀取資料庫 JSON
with open("attributes_label_map.json", "r", encoding="utf-8") as f:
    ATTRIBUTES_DB = json.load(f)
    
with open("subcategory_label_map.json", "r", encoding="utf-8") as f:
    SUBCATEGORY_DB = json.load(f)
# ============================

# 模型初始化：計算每個屬性類別的數量
n_article = len(ATTRIBUTES_DB["articleType"])
n_colour = len(ATTRIBUTES_DB["baseColour"])
n_season = len(ATTRIBUTES_DB["season"])
n_usage = len(ATTRIBUTES_DB["usage"])
n_subcat = len(SUBCATEGORY_DB["subCategory"])
# ============================

# 模型載入
from model_attributes import AttributePredictor
from model_subcategory import SubCategoryClassifier

device = torch.device("cuda" if torch.cuda.is_available() else "cpu") # 判斷是否有GPU，沒有就用CPU

# 建立模型架構
label_model = AttributePredictor(n_article, n_colour, n_season, n_usage)
label_model.load_state_dict(torch.load("best_model_attributes.pth", map_location=device)) # 載入訓練好的權重檔
label_model.to(device) # 把模型放到CPU/GPU
label_model.eval() # 設定模型為推論模式

recomm_model = SubCategoryClassifier(n_subcat)
recomm_model.load_state_dict(torch.load("best_model_subcategory.pth", map_location=device))
recomm_model.to(device)
recomm_model.eval()
# ============================


# 圖片預處理
def preprocess_image(image_path, target_size=(224, 224)):
    img = Image.open(image_path).convert("RGB") # 擷取圖片轉成RGB
    img = img.resize(target_size) # 調整圖片大小
    img_array = np.array(img) / 255.0 
    img_tensor = torch.tensor(img_array, dtype=torch.float32)
    img_tensor = img_tensor.permute(2, 0, 1).unsqueeze(0)  # (1,C,H,W)
    return img_tensor.to(device) # 
# ============================

# 預測attributes
def predict_attributes(img_tensor):
    with torch.no_grad():
        output = label_model(img_tensor)  # 模型輸出 logits

    result = {}
    '''start = 0
    for attr_name, attr_map in ATTRIBUTES_DB.items():
        end = start + len(attr_map)
        attr_probs = probs[start:end]
        # threshold >0.5 選標籤
        labels = [attr_map[str(i)] for i, p in enumerate(attr_probs) if p > 0.5]
        result[attr_name] = labels
        start = end'''
    
    # ------------------------
    # 情況一：model 輸出 dict
    #   例如：{"articleType": logits1, "baseColour": logits2, ...}
    # ------------------------
    if isinstance(output, dict):
        for attr_name in ["articleType", "baseColour", "season", "usage"]:
            logits = output.get(attr_name)
            if logits is None:
                result[attr_name] = []
                continue

            # logits shape: (batch, num_classes)
            probs = torch.sigmoid(logits)[0]    # (num_classes,)
            best_idx = int(torch.argmax(probs)) # 最大機率的那一個

            attr_map = ATTRIBUTES_DB[attr_name]
            best_label = attr_map[str(best_idx)]

            # 前端目前期待是一個「陣列」，所以用 [best_label]
            result[attr_name] = [best_label]

    # ------------------------
    # 情況二：model 輸出一條 Tensor（舊設計）
    #   例如先拼成 [articleType | baseColour | season | usage]
    # ------------------------
    elif isinstance(output, torch.Tensor):
        probs = torch.sigmoid(output)[0]  # (總長度,)

        ranges = [
            ("articleType", n_article),
            ("baseColour",  n_colour),
            ("season",      n_season),
            ("usage",       n_usage),
        ]

        start = 0
        for attr_name, n_cls in ranges:
            end = start + n_cls
            attr_probs = probs[start:end]         # 該類型的所有類別機率
            attr_map = ATTRIBUTES_DB[attr_name]

            best_idx = int(torch.argmax(attr_probs))  # 該區段中最大機率的 index
            best_label = attr_map[str(best_idx)]

            result[attr_name] = [best_label]
            start = end

    else:
        raise TypeError(f"Unsupported model output type: {type(output)}")

    # 保險：確保四個 key 一定存在
    for k in ["articleType", "baseColour", "season", "usage"]:
        result.setdefault(k, [])

    return result
# ============================

def predict_subcategory_from_image(img_tensor):
    """回傳 subcategory 字串（例如 top/bottom/dress），失敗就回 unknown"""
    try:
        with torch.no_grad():
            out = recomm_model(img_tensor)

        # 如果模型回 dict，就取第一個 tensor
        if isinstance(out, dict):
            out = next(iter(out.values()))

        if not isinstance(out, torch.Tensor):
            return "unknown"

        idx = int(torch.argmax(out[0]).item())
        sub_map = SUBCATEGORY_DB.get("subCategory", {})
        return sub_map.get(str(idx), "unknown")
    except Exception:
        return "unknown"

# 串api #
@app.route("/api/chat", methods=["POST"])
def api_chat():
    data = request.get_json() or {}
    messages = data.get("messages", [])

    if not messages:
        return jsonify({"error": "No messages provided"}), 400

    try:
        # 呼叫 OpenAI Chat Completion
        completion = client.chat.completions.create(
            model="gpt-4.1-mini",   # 或你想用的模型名稱
            messages=messages,
            temperature=0.7,
        )

        reply_text = completion.choices[0].message.content

        return jsonify({
            "text": reply_text
        })

    except Exception as e:
        # 出錯時讓前端有訊息
        print("OpenAI API error:", e)
        return jsonify({
            "error": "OpenAI API error",
            "detail": str(e)
        }), 500
# ============================

# 預測 subcategory

def predict_subcategory(attributes, clothes_db, top_k=5):
    recommendations = []

    for item in clothes_db:
        score = 0
        for attr_name, labels in attributes.items():
            if not labels:
                continue
            item_attr = item.get(attr_name, None)
            if item_attr is None:
                continue
            overlap = len(set(labels) & set(item_attr))
            score += overlap

        if score > 0:
            recommendations.append({
                "id": item["id"],
                "name": item["name"],
                "score": score
            })
    recommendations = sorted(recommendations, key=lambda x: -x["score"])[:top_k]

    return recommendations
# ============================

# API：標籤分類
@app.route("/predict-labels", methods=["POST"])
def predict_labels_api():
    if "image" not in request.files:
        return jsonify({"error": "No image uploaded"}), 400

    img = request.files["image"]
    save_path = os.path.join(UPLOAD_FOLDER, img.filename)
    img.save(save_path)

    img_tensor = preprocess_image(save_path)
    predicted_attributes = predict_attributes(img_tensor)
    

    return jsonify({
        "model_labels": predicted_attributes
    })


# ============================


# API：推薦服裝

@app.route("/recommend-by-tags", methods=["POST"])
def recommend_by_tags():
    """接收前端 JSON 標籤 → 到 upload 資料夾比對所有衣服圖片 → 回傳最相近的 image_id"""

    data = request.get_json()
    if not data:
        return jsonify({"error": "No JSON body"}), 400

    # 使用者送來的標籤
    target_tags = {
        "subcategory": data.get("subcategory"),
        "articleType": data.get("articleType"),
        "baseColour": data.get("baseColour"),
        "season": data.get("season"),
        "usage": data.get("usage")
    }

    # 沒有任何標籤就不進行推薦
    if not any(target_tags.values()):
        return jsonify({"error": "No valid tags provided"}), 400

    # =====================================================
    # 讀 upload/ 資料夾內所有衣服圖片
    # =====================================================
    all_images = [
        f for f in os.listdir(UPLOAD_FOLDER)
        if f.lower().endswith((".jpg", ".jpeg", ".png"))
    ]

    if not all_images:
        return jsonify({"error": "No images found in upload/ folder"}), 500

    results = []   # → [(match_score, filename)]

    # =====================================================
    # 對每一張衣服圖片跑模型做屬性預測
    # =====================================================
    for img_file in all_images:
        img_path = os.path.join(UPLOAD_FOLDER, img_file)

        # 預處理並送進模型
        img_tensor = preprocess_image(img_path)
        predicted = predict_attributes(img_tensor)  # 會回：{ articleType:[...], baseColour:[...], ... }
        # ✅ 只新增這兩行，不動其他
        pred_subcat = predict_subcategory_from_image(img_tensor)
        predicted["subcategory"] = [pred_subcat]
        
        # =================================================
        # 計算與使用者輸入的標籤相似度分數
        # =================================================
        score = 0

        for key, user_value in target_tags.items():
            if not user_value:
                continue  # 使用者沒提供這項標籤就跳過

            model_label_list = predicted.get(key, [])
            model_value = model_label_list[0] if model_label_list else None

            if model_value == user_value:
                score += 1  # 每對中一個屬性 +1 分

        results.append((score, img_file))

    # =====================================================
    # 按照相似度排序（分數高的在前）
    # =====================================================
    results.sort(reverse=True, key=lambda x: x[0])

    # 取前 3 個推薦
    top3 = [
        {"image_id": filename, "match_score": score}
        for score, filename in results[1:4]
    ]

    return jsonify({
        "input_tags": target_tags,
        "recommendations": top3
    })



@app.route("/recommend", methods=["POST"])
def recommend_api():
    if "image" not in request.files:
        return jsonify({"error": "No image uploaded"}), 400

    img = request.files["image"]
    save_path = os.path.join(UPLOAD_FOLDER, img.filename)
    img.save(save_path)

    img_tensor = preprocess_image(save_path)
    
    attributes = predict_attributes(img_tensor)

    recommendations = predict_subcategory(attributes, SUBCATEGORY_DB)
    return jsonify({
        "predicted_attributes": attributes,
        "recommended_items": recommendations
    })
# ============================

import os
from flask import send_from_directory, abort

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
UPLOAD_DIR = os.path.join(BASE_DIR, "upload")
PICTURE_DIR = os.path.join(BASE_DIR, "picture")

@app.route("/upload/<path:filename>")
def serve_upload(filename):
    file_path = os.path.join(UPLOAD_DIR, filename)
    if not os.path.exists(file_path):
        return abort(404)
    return send_from_directory(UPLOAD_DIR, filename)

@app.route("/picture/<path:filename>")
def serve_picture(filename):
    file_path = os.path.join(PICTURE_DIR, filename)
    if not os.path.exists(file_path):
        return abort(404)
    return send_from_directory(PICTURE_DIR, filename)

#=============================
'''@app.route("/")
def home():
    return "Flask server is running!"'''

# Main
if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5001, debug=True)
# ============================
