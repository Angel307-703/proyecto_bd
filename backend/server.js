require("dotenv").config();
const express = require("express");
const cors = require("cors");
const conexion = require("./db");
const { subirImagenBase64 } = require("./cloudinary");

const app = express();

app.use(cors());
app.use(express.json({ limit: "10mb" }));

function asegurarColumnaImagenUrl() {
  return new Promise((resolve, reject) => {
    conexion.query(
      "SHOW COLUMNS FROM productos LIKE 'imagen_url'",
      (error, columnas) => {
        if (error) {
          reject(error);
          return;
        }

        if (columnas.length > 0) {
          resolve();
          return;
        }

        conexion.query(
          "ALTER TABLE productos ADD COLUMN imagen_url VARCHAR(500) DEFAULT NULL",
          (errorAlter) => {
            if (errorAlter) {
              reject(errorAlter);
              return;
            }

            console.log("Columna 'imagen_url' agregada en 'productos'");
            resolve();
          }
        );
      }
    );
  });
}

function validarProducto(body) {
  const { nombre, precio, stock } = body || {};

  if (typeof nombre !== "string" || !nombre.trim()) {
    return { error: "El nombre del producto es obligatorio" };
  }

  const precioNumero = Number(precio);
  const stockNumero = Number(stock);

  if (Number.isNaN(precioNumero) || precioNumero < 0) {
    return { error: "El precio debe ser un número válido mayor o igual a 0" };
  }

  if (!Number.isInteger(stockNumero) || stockNumero < 0) {
    return { error: "El stock debe ser un número entero mayor o igual a 0" };
  }

  return {
    datos: {
      nombre: nombre.trim(),
      precio: precioNumero,
      stock: stockNumero,
    },
  };
}

app.get("/", (req, res) => {
  res.send("Servidor funcionando correctamente");
});

app.get("/productos", (req, res) => {
  const sql = "SELECT * FROM productos ORDER BY id DESC";

  conexion.query(sql, (error, resultados) => {
    if (error) {
      console.error("Error al consultar:", error);
      return res.status(500).json({ mensaje: "Error al consultar los productos" });
    }
    res.json(resultados);
  });
});

app.post("/productos", async (req, res) => {
  const validacion = validarProducto(req.body);
  if (validacion.error) {
    return res.status(400).json({ mensaje: validacion.error });
  }

  try {
    const { nombre, precio, stock } = validacion.datos;
    const { imagenBase64, imagen_url } = req.body;
    let urlImagenFinal =
      typeof imagen_url === "string" && imagen_url.trim()
        ? imagen_url.trim()
        : null;

    if (imagenBase64) {
      urlImagenFinal = await subirImagenBase64(imagenBase64);
    }

    const sql =
      "INSERT INTO productos (nombre, precio, stock, imagen_url) VALUES (?, ?, ?, ?)";
    const valores = [nombre, precio, stock, urlImagenFinal];

    conexion.query(sql, valores, (error, resultado) => {
      if (error) {
        console.error("Error al insertar:", error);
        return res.status(500).json({ mensaje: "Error al crear el producto" });
      }

      res.status(201).json({
        mensaje: "Producto creado correctamente",
        id: resultado.insertId,
        imagen_url: urlImagenFinal,
      });
    });
  } catch (error) {
    console.error("Error al subir imagen o crear producto:", error.message);
    res.status(500).json({
      mensaje: error.message || "Error al subir la imagen a Cloudinary",
    });
  }
});

app.put("/productos/:id", async (req, res) => {
  if (!/^[1-9]\d*$/.test(req.params.id)) {
    return res.status(400).json({ mensaje: "El identificador del producto no es válido" });
  }

  const validacion = validarProducto(req.body);
  if (validacion.error) {
    return res.status(400).json({ mensaje: validacion.error });
  }

  try {
    const id = req.params.id;
    const { nombre, precio, stock } = validacion.datos;
    const { imagenBase64, imagen_url, eliminarImagen } = req.body;

    let sql;
    let valores;
    let urlImagenRespuesta = null;

    if (imagenBase64) {
      urlImagenRespuesta = await subirImagenBase64(imagenBase64);
      sql =
        "UPDATE productos SET nombre = ?, precio = ?, stock = ?, imagen_url = ? WHERE id = ?";
      valores = [nombre, precio, stock, urlImagenRespuesta, id];
    } else if (eliminarImagen === true) {
      sql =
        "UPDATE productos SET nombre = ?, precio = ?, stock = ?, imagen_url = NULL WHERE id = ?";
      valores = [nombre, precio, stock, id];
    } else if (typeof imagen_url === "string" && imagen_url.trim()) {
      urlImagenRespuesta = imagen_url.trim();
      sql =
        "UPDATE productos SET nombre = ?, precio = ?, stock = ?, imagen_url = ? WHERE id = ?";
      valores = [nombre, precio, stock, urlImagenRespuesta, id];
    } else {
      sql =
        "UPDATE productos SET nombre = ?, precio = ?, stock = ? WHERE id = ?";
      valores = [nombre, precio, stock, id];
    }

    conexion.query(sql, valores, (error, resultado) => {
      if (error) {
        console.error("Error al actualizar:", error);
        return res.status(500).json({ mensaje: "Error al actualizar el producto" });
      }
      if (resultado.affectedRows === 0) {
        return res.status(404).json({ mensaje: "No se encontró el producto" });
      }
      res.json({
        mensaje: "Producto actualizado correctamente",
        imagen_url: urlImagenRespuesta,
      });
    });
  } catch (error) {
    console.error("Error al actualizar producto o imagen:", error.message);
    res.status(500).json({
      mensaje: error.message || "Error al actualizar la imagen en Cloudinary",
    });
  }
});

app.delete("/productos/:id", (req, res) => {
  if (!/^[1-9]\d*$/.test(req.params.id)) {
    return res.status(400).json({ mensaje: "El identificador del producto no es válido" });
  }

  const sql = "DELETE FROM productos WHERE id = ?";

  conexion.query(sql, [req.params.id], (error, resultado) => {
    if (error) {
      console.error("Error al eliminar:", error);
      return res.status(500).json({ mensaje: "Error al eliminar el producto" });
    }
    if (resultado.affectedRows === 0) {
      return res.status(404).json({ mensaje: "No se encontró el producto" });
    }
    res.json({ mensaje: "Producto eliminado correctamente" });
  });
});


// ========================================================
// RUTAS DE RESEÑAS DE PRODUCTOS (MONGODB - NoSQL)
// ========================================================

// 8. Obtener todas las reseñas (READ)
app.get("/resenas", async (req, res) => {
  try {
    const resenas = await Resena.find().sort({ fecha: -1 });
    res.json(resenas);
  } catch (error) {
    console.error("Error al obtener las reseñas:", error.message);
    res.status(500).json({ error: "Error al obtener las reseñas" });
  }
});

// Crear una nueva reseña (CREATE)
app.post("/resenas", async (req, res) => {
  try {
    const { producto, cliente, calificacion, comentario, etiquetas, detalles } = req.body;

    if (!producto || !cliente || !calificacion || !comentario) {
      return res.status(400).json({ error: "Todos los campos obligatorios deben estar presentes" });
    }

    const nuevaResena = new Resena({
      producto,
      cliente,
      calificacion: Number(calificacion),
      comentario,
      etiquetas: {
        pros: detalles.pros || "",
        contras: detalles.contras || ""
      },
    });
    const resenaGuardada = await nuevaResena.save();

    res.status(201).json({
      mensaje: "Reseña creada correctamente",
      id: resenaGuardada._id,
      documento: resenaGuardada,
    });
  } catch (error) {
    console.error("Error al crear la reseña:", error.message);
    res.status(500).json({ error: "Error al crear la reseña" });
  }
});

// 10. Actualizar una reseña existente por su _id (UPDATE)

app.put("/reseñas/:id", async (req, res) => {
    try {
        const id = req.params.id;
        const {producto, cliente, calificacion, comentario, etiquetas, detalles} = req.body;

        const resenaActualizada = await Resena.findByidAndUpdate(
            id,
            {
                producto,
                cliente,
                calificacion: Number(calificacion),
                comentario,
                etiquetas: Array.isArray(etiquetas) ? etiquetas: [],
                detalles: {
                    pros: detalles?.pros || "",
                    contras: detalles?.contras || "",
                },
            },
            {new: true, runValidators: true}
        );
        if (!resenaActualizada) {
            return res.status(404).json({mensaje: "Reseña no encontrada"});
        }

        res.json({
            mensaje: "Reseña actualizada correctamente",
            documento: resenaActualizada,
        });
    } catch (error) {
        console.error("Error al actualizar reseña:", error);
        res.status(500).json({mensaje: "Error al actualizar la reseña"});
    }
});

// 11. Eliminar una reseña por su _id (DELETE)
app.delete("/resenas/:id", async(req, res) => {
    try {
        const id = req.params.id;
        const resenaEliminada = await Resena.findByidAndDelete(id);

        if (!resenaEliminada) {
            return res.status(404).json({mensaje: "Reseña no encontrada"});
        }
        res.json({mensaje: "Reseña eliminada correctamente"});
    } catch (error) {
        console.error("Error al eliminar reseña:", error);
        res.status(500).json({mensaje: "Error al eliminar la reseña"});
    }
});

function validarContacto(body) {
  const { nombre, correo, asunto, mensaje } = body || {};
  const datos = [nombre, correo, asunto, mensaje];

  if (datos.some((valor) => typeof valor !== "string" || !valor.trim())) {
    return { error: "Todos los campos son obligatorios" };
  }

  const valores = datos.map((valor) => valor.trim());
  const [nombreLimpio, correoLimpio, asuntoLimpio, mensajeLimpio] = valores;

  if (
    nombreLimpio.length > 100 ||
    correoLimpio.length > 254 ||
    asuntoLimpio.length > 150 ||
    mensajeLimpio.length > 5000
  ) {
    return { error: "Uno o más campos superan el límite permitido" };
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correoLimpio)) {
    return { error: "Ingresa un correo electrónico válido" };
  }

  return { valores };
}

app.post("/contacto", (req, res) => {
  const validacion = validarContacto(req.body);
  if (validacion.error) {
    return res.status(400).json({ mensaje: validacion.error });
  }

  const sql =
    "INSERT INTO contactos (nombre, correo, asunto, mensaje) VALUES (?, ?, ?, ?)";

  conexion.query(sql, validacion.valores, (error, resultado) => {
    if (error) {
      console.error("Error al guardar el mensaje de contacto:", error);
      return res.status(500).json({ mensaje: "Error al enviar el mensaje" });
    }

    res.status(201).json({
      mensaje: "Mensaje enviado correctamente",
      id: resultado.insertId,
    });
  });
});

app.put("/contacto/mensajes/:id", (req, res) => {
  if (!/^[1-9]\d*$/.test(req.params.id)) {
    return res.status(400).json({ mensaje: "El identificador del mensaje no es válido" });
  }

  const validacion = validarContacto(req.body);
  if (validacion.error) {
    return res.status(400).json({ mensaje: validacion.error });
  }

  const sql =
    "UPDATE contactos SET nombre = ?, correo = ?, asunto = ?, mensaje = ? WHERE id = ?";

  conexion.query(sql, [...validacion.valores, req.params.id], (error, resultado) => {
    if (error) {
      console.error("Error al actualizar el mensaje de contacto:", error);
      return res.status(500).json({ mensaje: "Error al actualizar el mensaje" });
    }
    if (resultado.affectedRows === 0) {
      return res.status(404).json({ mensaje: "No se encontró el mensaje" });
    }
    res.json({ mensaje: "Mensaje actualizado correctamente" });
  });
});

app.get("/contacto/mensajes", (req, res) => {
  const sql =
    "SELECT id, nombre, correo, asunto, mensaje, fecha_creacion FROM contactos ORDER BY fecha_creacion DESC";

  conexion.query(sql, (error, resultados) => {
    if (error) {
      console.error("Error al consultar los mensajes de contacto:", error);
      return res.status(500).json({ mensaje: "Error al consultar los mensajes" });
    }
    res.json(resultados);
  });
});

app.delete("/contacto/mensajes/:id", (req, res) => {
  if (!/^[1-9]\d*$/.test(req.params.id)) {
    return res.status(400).json({ mensaje: "El identificador del mensaje no es válido" });
  }

  const sql = "DELETE FROM contactos WHERE id = ?";
  conexion.query(sql, [req.params.id], (error, resultado) => {
    if (error) {
      console.error("Error al eliminar el mensaje de contacto:", error);
      return res.status(500).json({ mensaje: "Error al eliminar el mensaje" });
    }
    if (resultado.affectedRows === 0) {
      return res.status(404).json({ mensaje: "No se encontró el mensaje" });
    }
    res.json({ mensaje: "Mensaje eliminado correctamente" });
  });
});

const PORT = process.env.PORT || 3000;
asegurarColumnaImagenUrl()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Servidor ejecutándose en http://localhost:${PORT}`);
    });
  })
  .catch((error) => {
    console.error("No se pudo preparar la columna 'imagen_url':", error.message);
    conexion.end(() => {
      process.exitCode = 1;
    });
  });