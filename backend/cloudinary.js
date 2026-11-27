require("dotenv").config();
const cloudinary = require("cloudinary").v2;

const cloudname = (process.env.CLOUDINARY_CLOUD_NAME || "").trim();
const apiKey = (process.env.CLOUDINARY_API_KEY || "").trim();
const apiSecret = (process.env.CLOUDINARY_API_SECRET || "").trim();

cloudinary.config({
    cloud_name: cloudname,
    api_key: apiKey,
    api_secret: apiSecret,
});

async function subirImagenBase64(base64Image) {
    if (!cloudname || !apiKey || !apiSecret) {
        throw new Error(
            "Las credenciales de Cloudinary no están configuradas correctamente."
        );
    }

    if (apiSecret.includes("...")) {
        throw new Error("El API Secret de Cloudinary está truncado.");
    }

    const resultado = await cloudinary.uploader.upload(base64Image, {
        folder: "mi_tienda_productos",
        resource_type: "image",
    });

    return resultado.secure_url;
}

module.exports = { cloudinary, subirImagenBase64 };