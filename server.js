import express from 'express';
import cors from 'cors';
import { GoogleGenerativeAI } from '@google/generative-ai';
import * as dotenv from 'dotenv';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

// ES module fix
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables
dotenv.config();

// Check for API key
if (!process.env.GEMINI_API_KEY) {
    console.error('GEMINI_API_KEY không được cấu hình trong file .env');
    process.exit(1);
}

const app = express();

// Use Helmet for security
app.use(helmet());

// Configure CORS
const allowedOrigins = process.env.NODE_ENV === 'production'
    ? [process.env.FRONTEND_URL]
    : ['http://localhost:3000', 'http://localhost:5173', 'http://localhost:4173'];

app.use(cors({
    origin: function(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
            callback(null, true);
        } else {
            callback(new Error('Không được phép bởi CORS'));
        }
    },
    credentials: true
}));

// Rate limiting
const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100 // limit each IP to 100 requests per windowMs
});

app.use('/api/', apiLimiter);

// Body parser with size limit
app.use(express.json({ limit: '50mb' }));

// Initialize Gemini AI
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// Request validation middleware
const validateRequest = (req, res, next) => {
    const { image, prompt } = req.body;
    if (!image || !prompt) {
        return res.status(400).json({
            success: false,
            error: 'Thiếu thông tin image hoặc prompt'
        });
    }
    next();
};

// Image generation endpoint
app.post('/api/generate-image', validateRequest, async (req, res) => {
    try {
        const { image, prompt } = req.body;
        
        // Check image size
        if (image.length > 10 * 1024 * 1024) { // 10MB
            throw new Error('Kích thước ảnh quá lớn');
        }

        const model = genAI.getGenerativeModel({ model: "gemini-pro-vision" });
        
        const result = await model.generateContent([
            image,
            prompt
        ]);

        const response = await result.response;
        
        if (!response || !response.text()) {
            throw new Error('Không nhận được kết quả từ AI');
        }

        res.json({ 
            success: true,
            generatedImage: response.text() 
        });
    } catch (error) {
        console.error('Lỗi khi xử lý:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Đã có lỗi xảy ra'
        });
    }
});

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({ status: 'OK' });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
    console.log(`Server đang chạy trên port ${PORT}`);
});