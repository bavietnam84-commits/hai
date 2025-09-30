/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GoogleGenAI, Modality } from "@google/genai";

// Fix: Cast DOM elements to their specific types to resolve property access errors.
const imageUpload = document.getElementById('imageUpload') as HTMLInputElement;
const originalImageContainer = document.getElementById('originalImageContainer') as HTMLElement;
const generateBtn = document.getElementById('generateBtn') as HTMLButtonElement;
const generatedImageDisplay = document.getElementById('generatedImageDisplay') as HTMLImageElement;
const generatedPlaceholder = document.getElementById('generatedPlaceholder') as HTMLElement;
const loadingIndicator = document.getElementById('loadingIndicator') as HTMLElement;
const loadingMessage = document.getElementById('loadingMessage') as HTMLElement;
const downloadBtn = document.getElementById('downloadBtn') as HTMLButtonElement;
const errorMessageEl = document.getElementById('errorMessage') as HTMLElement;
const presetOptionsDiv = document.getElementById('presetOptions') as HTMLElement;
const backgroundMusic = document.getElementById('backgroundMusic') as HTMLAudioElement;
const musicControlBtn = document.getElementById('musicControlBtn') as HTMLButtonElement;
const playIcon = document.getElementById('playIcon') as HTMLElement;
const pauseIcon = document.getElementById('pauseIcon') as HTMLElement;
const musicSelect = document.getElementById('musicSelect') as HTMLSelectElement;
const customPromptContainer = document.getElementById('customPromptContainer') as HTMLElement;
const customPromptInput = document.getElementById('customPromptInput') as HTMLTextAreaElement;


let uploadedFileData: {
    base64: string | null;
    mimeType: string | null;
} = {
    base64: null,
    mimeType: null,
};
let uploadedImageElement: HTMLImageElement | null = null;
let currentAIPrompt: string | null = null;
let loadingInterval: number | null = null;

// Danh sách các Preset Biến Hình
const TRANSFORMATION_PRESETS = [
    {
        "id": "hanfu_classic",
        "title": "Hanfu Cổ Điển",
        "prompt": "Transform the uploaded portrait into a Mid-Autumn Festival portrait. Outfit: traditional Chinese hanfu, bright red silk with golden embroidery. Background: glowing night sky filled with shimmering lanterns and moonlight. Atmosphere: festive, radiant, elegant. Style: photorealistic with magical glow."
    },
    {
        "id": "hanfu_royal",
        "title": "Hanfu Hoàng Gia",
        "prompt": "Turn the uploaded photo into a royal Mid-Autumn scene. Outfit: ancient Chinese-style hanfu with layered red and gold fabric, ornate hair accessories. Background: full moon, sparkling lanterns, red palace walls with warm lights. Mood: majestic, traditional, cinematic."
    },
    {
        "id": "ao_tu_than",
        "title": "Áo Tứ Thân (Việt Nam)",
        "prompt": "Transform the uploaded photo into a Vietnamese Mid-Autumn Festival portrait. Outfit: traditional Vietnamese áo tứ thân in deep red with a golden silk sash and headscarf. Background: glowing lanterns, full moon, and bamboo decorations. Colors: bright red and golden. Style: photorealistic with warm festive lighting."
    },
    {
        "id": "ao_dai",
        "title": "Áo Dài (Việt Nam)",
        "prompt": "Enhance the uploaded portrait as a Mid-Autumn celebration photo. Outfit: Vietnamese áo dài with long flowing red fabric and golden embroidered patterns. Background: shimmering lanterns, dragon dance elements, glowing night festival. Style: photorealistic yet elegant, combining traditional and modern aesthetics."
    },
    {
        "id": "fusion_style",
        "title": "Fusion: Áo Dài + Hanfu",
        "prompt": "Create a festive portrait from the uploaded photo. Outfit: fusion of Vietnamese áo dài and Chinese hanfu, dominant red and gold colors, decorated with lantern motifs. Background: glowing Mid-Autumn festival night with sparkling lanterns, floating candles, and a radiant full moon. Mood: magical, cross-cultural celebration. Style: photorealistic, detailed textures, radiant glow."
    },
    {
        "id": "custom",
        "title": "Tùy Chỉnh ✍️",
        "prompt": "" // Prompt is user-defined
    }
];

// Danh sách nhạc nền
const MUSIC_TRACKS = [
    { id: 'festive', title: 'Nhạc Hội Trung Thu', url: 'https://cdn.pixabay.com/audio/2022/09/20/audio_5998782f02.mp3' },
    { id: 'gentle', title: 'Giai Điệu Êm Dịu', url: 'https://cdn.pixabay.com/audio/2022/11/17/audio_854d6b2255.mp3' },
    { id: 'upbeat', title: 'Không Khí Sôi Động', url: 'https://cdn.pixabay.com/audio/2023/05/29/audio_3439c27993.mp3' },
];

// --- CÁC HÀM TIỆN ÍCH ---

const hideElement = (el: HTMLElement) => el.classList.add('hidden');
const showElement = (el: HTMLElement, display = 'flex') => { el.classList.remove('hidden'); el.style.display = display; };

// Hàm kiểm tra xem đã sẵn sàng tạo ảnh chưa
const checkReadiness = () => {
    const isCustomSelected = !!document.getElementById('preset-custom')?.classList.contains('selected');
    let isPromptReady = false;

    if (isCustomSelected) {
        isPromptReady = customPromptInput.value.trim().length > 0;
    } else {
        isPromptReady = !!currentAIPrompt;
    }
    
    generateBtn.disabled = !(uploadedFileData.base64 && isPromptReady);
};


// Hiển thị lỗi
const displayError = (message: string) => {
    errorMessageEl.textContent = `Lỗi: ${message}`;
    showElement(errorMessageEl, 'block');
    hideElement(loadingIndicator);
    checkReadiness(); // Cập nhật trạng thái nút
};

// Hàm chuyển đổi Blob/File thành Base64
const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
            // Fix: Cast reader.result to string to use the 'split' method, as it can also be an ArrayBuffer.
            const base64String = (reader.result as string).split(',')[1];
            resolve(base64String);
        };
        reader.onerror = error => reject(error);
        reader.readAsDataURL(file);
    });
};

// --- ĐIỀU KHIỂN NHẠC NỀN ---
musicControlBtn.addEventListener('click', () => {
    if (backgroundMusic.paused) {
        backgroundMusic.play().catch(e => console.error("Audio play failed:", e));
        showElement(pauseIcon, 'block');
        hideElement(playIcon);
    } else {
        backgroundMusic.pause();
        showElement(playIcon, 'block');
        hideElement(pauseIcon);
    }
});

musicSelect.addEventListener('change', () => {
    const newSrc = musicSelect.value;
    const wasPlaying = !backgroundMusic.paused;

    backgroundMusic.src = newSrc;
    backgroundMusic.load(); // Tải nguồn nhạc mới

    if (wasPlaying) {
        backgroundMusic.play().catch(e => console.error("Audio play failed on track change:", e));
    }
});

const populateMusicSelector = () => {
    MUSIC_TRACKS.forEach(track => {
        const option = document.createElement('option');
        option.value = track.url;
        option.textContent = track.title;
        musicSelect.appendChild(option);
    });
    // Đặt nguồn nhạc ban đầu
    if (MUSIC_TRACKS.length > 0) {
        backgroundMusic.src = MUSIC_TRACKS[0].url;
    }
};

// --- TÍNH NĂNG CHỌN PRESET ---

// Hàm chọn preset
const selectPreset = (presetId: string) => {
    const selectedPreset = TRANSFORMATION_PRESETS.find(p => p.id === presetId);

    // Xử lý hiển thị prompt tùy chỉnh
    if (presetId === 'custom') {
        showElement(customPromptContainer, 'block');
        currentAIPrompt = customPromptInput.value.trim(); // Lấy giá trị hiện tại
    } else {
        hideElement(customPromptContainer);
        if (selectedPreset) {
            currentAIPrompt = selectedPreset.prompt;
        } else {
            currentAIPrompt = null;
        }
    }

    // Cập nhật giao diện người dùng (CSS)
    document.querySelectorAll('.preset-button').forEach(btn => {
        // Fix: Cast the element to HTMLButtonElement to access the 'disabled' property.
        const button = btn as HTMLButtonElement;
        button.classList.remove('selected', 'bg-red-600', 'hover:bg-red-700', 'text-white');
        button.classList.add('bg-gray-200', 'hover:bg-gray-300', 'text-gray-800');
        button.disabled = false;
    });

    const selectedEl = document.getElementById(`preset-${presetId}`);
    if (selectedEl) {
        selectedEl.classList.remove('bg-gray-200', 'hover:bg-gray-300', 'text-gray-800');
        selectedEl.classList.add('selected', 'bg-red-600', 'hover:bg-red-700', 'text-white');
    }

    checkReadiness(); // Kiểm tra và kích hoạt/vô hiệu hóa nút generate
};

// Hàm tạo các nút preset
const createPresetButtons = () => {
    TRANSFORMATION_PRESETS.forEach(preset => {
        const button = document.createElement('button');
        button.id = `preset-${preset.id}`;
        button.className = 'preset-button bg-gray-200 text-gray-800 font-medium py-2 px-4 rounded-full transition-colors duration-200 text-sm hover:bg-gray-300 shadow-sm';
        button.textContent = preset.title;
        if (preset.prompt) {
            button.title = preset.prompt;
        }

        button.addEventListener('click', () => {
            selectPreset(preset.id);
        });

        presetOptionsDiv.appendChild(button);
    });
};

// Lắng nghe sự kiện nhập liệu trên textarea prompt tùy chỉnh
customPromptInput.addEventListener('input', () => {
    const isCustomSelected = !!document.getElementById('preset-custom')?.classList.contains('selected');
    if (isCustomSelected) {
        currentAIPrompt = customPromptInput.value.trim();
        checkReadiness();
    }
});


// --- XỬ LÝ TẢI ẢNH ---

imageUpload.addEventListener('change', async (e: Event) => {
    // Fix: Cast e.target to HTMLInputElement to access the 'files' property.
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file || !file.type.startsWith('image/')) {
        uploadedFileData.base64 = null;
        uploadedFileData.mimeType = null;
        checkReadiness();
        return;
    }

    try {
        uploadedFileData.base64 = await fileToBase64(file);
        uploadedFileData.mimeType = file.type;

        // Hiển thị ảnh gốc
        const imageUrl = URL.createObjectURL(file);

        if (uploadedImageElement) {
            originalImageContainer.removeChild(uploadedImageElement);
        }

        uploadedImageElement = document.createElement('img');
        uploadedImageElement.src = imageUrl;
        uploadedImageElement.alt = "Ảnh Gốc Đã Tải Lên";
        originalImageContainer.innerHTML = '';
        originalImageContainer.appendChild(uploadedImageElement);

        hideElement(errorMessageEl);
        hideElement(generatedImageDisplay);
        generatedImageDisplay.classList.remove('swaying-lanterns'); // Reset animation
        showElement(generatedPlaceholder, 'block');
        downloadBtn.disabled = true;

    } catch (error) {
        displayError('Không thể xử lý tệp ảnh. Vui lòng thử tệp khác.');
        uploadedFileData.base64 = null;
        uploadedFileData.mimeType = null;
    } finally {
        checkReadiness(); // Cập nhật trạng thái nút
    }
});

        // --- TÍNH NĂNG BIẾN HÌNH AI (GEMINI) ---

generateBtn.addEventListener('click', async () => {
    if (!uploadedFileData.base64 || !currentAIPrompt) {
        displayError("Vui lòng tải ảnh lên và chọn/nhập một Phong Cách Biến Hình.");
        return;
    }

    // Vô hiệu hóa nút và hiển thị loading
    generateBtn.disabled = true;
    hideElement(generatedImageDisplay);
    generatedImageDisplay.classList.remove('animated-result', 'swaying-lanterns'); // Reset animations
    hideElement(generatedPlaceholder);
    hideElement(errorMessageEl);
    showElement(loadingIndicator);
    downloadBtn.disabled = true;

    try {
        const API_URL = import.meta.env.PROD 
          ? 'https://your-render-app.onrender.com/api/generate-image'
          : 'http://localhost:3001/api/generate-image';
        const response = await fetch(API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                image: uploadedFileData.base64,
                prompt: currentAIPrompt
            })
        });

        if (!response.ok) {
            throw new Error('Lỗi khi gọi API');
        }

        const data = await response.json();
        if (!data.success) {
            throw new Error(data.error || 'Không thể tạo hình ảnh');
        }

        // Hiển thị kết quả
        generatedImageDisplay.src = data.generatedImage;
        hideElement(loadingIndicator);
        showElement(generatedImageDisplay, 'block');
        generatedImageDisplay.classList.add('animated-result', 'swaying-lanterns');
        downloadBtn.disabled = false;
    } catch (error) {
        hideElement(loadingIndicator);
        displayError(error.message || 'Đã có lỗi xảy ra khi tạo hình ảnh');
        downloadBtn.disabled = true;
    } finally {
        generateBtn.disabled = false;
    }    // Bật nhạc nếu đang tắt
    if (backgroundMusic.paused) {
        backgroundMusic.play().catch(e => console.error("Audio play failed:", e));
        showElement(pauseIcon, 'block');
        hideElement(playIcon);
    }

    // Hiển thị thông báo tải động
    const loadingMessages = [
        "AI đang thắp sáng những chiếc đèn lồng lung linh...",
        "Đang chuẩn bị mâm cỗ Trung Thu thịnh soạn...",
        "Họa sĩ AI đang vẽ vầng trăng tròn vành vạnh...",
        "Chú Cuội và chị Hằng đang dõi theo tác phẩm...",
        "Triệu hồi năng lượng đêm rằm tháng Tám...",
        "Pha trộn màu sắc của lễ hội và phép màu...",
        "Kiên nhẫn một chút, tác phẩm sắp hoàn thành!",
        "Đang rước đèn ông sao đi khắp nơi..."
    ];
    let messageIndex = 0;
    if (loadingInterval) clearInterval(loadingInterval);
    loadingMessage.textContent = loadingMessages[messageIndex];
    loadingInterval = window.setInterval(() => {
        messageIndex = (messageIndex + 1) % loadingMessages.length;
        loadingMessage.textContent = loadingMessages[messageIndex];
    }, 2500);


    try {
        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash-image-preview',
            contents: {
                parts: [
                    { text: currentAIPrompt },
                    {
                        inlineData: {
                            mimeType: uploadedFileData.mimeType as string,
                            data: uploadedFileData.base64,
                        },
                    },
                ],
            },
            config: {
                responseModalities: [Modality.IMAGE, Modality.TEXT],
            },
        });

        let base64Data = null;
        if (response.candidates && response.candidates.length > 0 && response.candidates[0].content && response.candidates[0].content.parts) {
            for (const part of response.candidates[0].content.parts) {
                if (part.inlineData && part.inlineData.data) {
                    base64Data = part.inlineData.data;
                    break;
                }
            }
        }

        if (base64Data) {
            const imageUrl = `data:image/png;base64,${base64Data}`;
            generatedImageDisplay.src = imageUrl;
            showElement(generatedImageDisplay, 'block');
            generatedImageDisplay.classList.add('animated-result', 'swaying-lanterns'); // Apply animations
            hideElement(generatedPlaceholder);
            downloadBtn.disabled = false;
        } else {
            const textResponse = response.text;
            if (textResponse) {
                displayError(`AI không tạo ra hình ảnh. Phản hồi từ AI: ${textResponse}`);
            } else {
                displayError("AI không tạo ra được hình ảnh. Vui lòng thử lại với ảnh khác hoặc một yêu cầu khác.");
            }
        }

    } catch (error) {
        console.error(error);
        displayError("Rất tiếc, đã có lỗi xảy ra. Vui lòng thử lại sau hoặc chọn một bức ảnh khác.");
    } finally {
        hideElement(loadingIndicator);
        if (loadingInterval) {
            clearInterval(loadingInterval);
            loadingInterval = null;
        }
        checkReadiness(); // Cập nhật trạng thái nút
    }
});

// --- TẢI ẢNH VỀ ---

downloadBtn.addEventListener('click', () => {
    const imageURL = generatedImageDisplay.src;
    if (!imageURL || generatedImageDisplay.classList.contains('hidden')) {
        alert("Vui lòng tạo ảnh AI trước khi tải về.");
        return;
    }

    const link = document.createElement('a');
    link.href = imageURL;
    link.download = 'trung_thu_ai_' + Date.now() + '.png';

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
});

// Thiết lập trạng thái ban đầu
document.addEventListener('DOMContentLoaded', () => {
    createPresetButtons(); // Tạo các nút preset
    populateMusicSelector(); // Tạo các lựa chọn nhạc
    hideElement(generatedImageDisplay);
    showElement(generatedPlaceholder, 'block');
    checkReadiness(); // Thiết lập trạng thái ban đầu của nút generate (disabled)
});