//EJERCICIO 1 - PROGRA WEB II - EXPRESS 4 - RELACION M:N

const express = require('express');
const app = express();
const port = 3001;
const { Sequelize, DataTypes } = require('sequelize');
const seeder = require('./seed.js');

const sequelize = new Sequelize({
  dialect: 'sqlite',
  storage: 'alumno_cursada_MN.db',
  define: {
    defaultScope: {
      attributes: { exclude: ['createdAt', 'updatedAt'] }, //se excluyen los atributos que se generan por default
    },
  },
});

// MODELOS
const Alumno = sequelize.define('alumnos', 
{
  nombre: { 
    type: DataTypes.STRING, 
    allowNull: false,
    validate: {
      notNull: {
        msg: 'El campo "nombre" no puede ser nulo'
      },
      notEmpty: {
        msg: 'El campo "nombre" no puede estar vacío'
      }
    }
  },
  email: { 
    type: DataTypes.STRING, 
    allowNull: false, 
    validate: { 
      isEmail: true,
      notNull: {
        msg: 'El campo "email" no puede ser nulo'
      },
      notEmpty: {
        msg: 'El campo "email" no puede estar vacío'
      }
    } 
  },
  fecha_nacimiento: { 
    type: DataTypes.DATEONLY, 
    allowNull: false,
    validate: {
      notNull: {
        msg: 'El campo "fecha de nacimiento" no puede ser nulo'
      },
      notEmpty: {
        msg: 'El campo "fecha de nacimiento" no puede estar vacío'
      }
    } 
  },
});

const Materia = sequelize.define('materias', {
  nombre: { 
    type: DataTypes.STRING, 
    allowNull: false,
    validate: {
      notNull: {
        msg: 'El campo "nombre" no puede ser nulo'
      },
      notEmpty: {
        msg: 'El campo "nombre" no puede estar vacío'
      }
    } 
  },
  cuatrimestre: { 
    type: DataTypes.INTEGER, 
    allowNull: false, 
    validate: { 
      notNull: {
        msg: 'El campo "cuatrimestre" no puede ser nulo'
      },
      notEmpty: {
        msg: 'El campo "cuatrimestre" no puede estar vacío'
      },
      isIn: {
        args: [[1, 2]],
        msg: 'El campo "cuatrimestre" debe ser una de las siguientes opciones: 1 o 2.'
      }
    }
  },
});

// TABLA INTERMEDIA CON DATOS

const Cursada = sequelize.define('cursadas', {
  anio: { 
    type: DataTypes.INTEGER, 
    allowNull: false,
    validate: {
      notNull: {
        msg: 'El campo "anio" no puede ser nulo'
      },
      notEmpty: {
        msg: 'El campo "anio" no puede estar vacío'
      },
      max: 2100,
      min: 1,
    }  
  },
  aprobada: { 
    type: DataTypes.BOOLEAN, 
    allowNull: true, 
    defaultValue: null,
    validate: {
      isIn: {
        args: [[0, 1, false, true, null]],
        msg: 'El campo "aprobada" debe ser una de las siguientes opciones: 1 / true (=verdadero), 0 / false (=falso) o null en caso que la materia este siendo cursada.'
      }
    }
  },
});

// RELACIONES
Alumno.belongsToMany(Materia, { through: Cursada, as: 'materias' });
Materia.belongsToMany(Alumno, { through: Cursada, as: 'alumnos' });

app.use(express.json());
 
//Sincronizacion e inicio - Sincroniza los modelos definidos con la BBDD = crea las tablas.
sequelize.sync({ force: true })
  .then(() => {
    app.listen(port, () => {
      popular(); //funcion que llena las tablas con los datos del seeder. 
      console.log('El servidor está corriendo en el puerto ' + port);
    });
  })
  .catch((error) => {
    console.error('Error al sincronizar la base de datos:', error);
  });

async function popular() {
  //Se verifica que alumnos y materias esten vacios. Para esto se utilizan los contadores. 
  const qAlumnos = await Alumno.count();
  const qMaterias = await Materia.count();
  //Las tablas se llenan solo si los contadores estan en cero.
  if(qAlumnos==0 && qMaterias==0) {
    //Se inserta múltiples registros de un solo golpe usando un array de objetos (seeder)
    //y se asegura que cada objeto cumpla con las reglas del modelo antes de insertarlo.
    await Alumno.bulkCreate(seeder.alumnos, { validate: true });
    await Materia.bulkCreate(seeder.materias, { validate: true });
    //Una vez creados en la base de datos, el código los vuelve a consultar y los guarda en las variables alumnos y materias. 
    //Esto se hace para obtener los objetos con sus respectivos IDs generados por la base de datos.
    let alumnos = await Alumno.findAll()
    let materias = await Materia.findAll()

    //addMaterias es un mixins de Sequelize. Primer caso: indica que la primer materia de la lista 
    //esta vinculada con el primer alumno de la lista.
    await alumnos[0].addMaterias(materias[0], { through: { anio: 2023 } });
    await alumnos[0].addMaterias(materias[1], { through: { anio: 2023, aprobada: true } });

    await alumnos[1].addMaterias(materias[0], { through: { anio: 2023, aprobada: false } });
    await alumnos[1].addMaterias(materias[1], { through: { anio: 2024 } });
  }
}
//------------------------------------------------
// METODOS

app.get('/alumnos', async (req, res) => {
    const data = await Alumno.findAll()
    res.json(data)
});

app.get('/alumnos/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const unAlumno = await Alumno.findByPk(id, {
      include: {
        association: 'materias',
        through: {
          attributes: ['anio', 'aprobada']
        }
      },
    });
    if (unAlumno === null) {
      return res.status(404).json({ error: `No se encontró el alumno con ID ${id}.` });
    } else {
      res.json(unAlumno);
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ha ocurrido un error al ejecutar la consulta.' });
  }
});

app.post('/alumnos', async (req, res) => {
  try {
    const unAlumno = await Alumno.create(req.body);

    if (Array.isArray(req.body.materias)) {

      for (const m of req.body.materias) {

        const materia = await Materia.findByPk(m.id);

        if (!materia) {
          return res.status(400).json({ error: `Materia ${m.id} no existe`});
        }

        await unAlumno.addMateria(materia, {
          through: {
            anio: m.anio,
            aprobada: m.aprobada ?? null
          }
        });
      }
    }
    res.json({ id: unAlumno.id });
  } catch (error) {
    console.error(error);
    res.status(409).json({ errores: error.errors?.map(e => e.message) });
  }
});

app.patch('/alumnos/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const [affectedRows] = await Alumno.update(req.body, {
      where: { id }
    });

    if (affectedRows === 0) {
      return res.status(404).json({ error: `No se encontró el alumno con ID ${id}.` });
    }

    const alumno = await Alumno.findByPk(id);

    //ACTUALIZAR MATERIAS CON DATOS DE CURSADA
    if (Array.isArray(req.body.materias)) {

      // borrar relaciones anteriores
      await alumno.setMaterias([]);

      for (const m of req.body.materias) {

        if (!m.id || !m.anio) {
          return res.status(400).json({
            error: 'Cada materia debe tener id y anio'
          });
        }

        const materia = await Materia.findByPk(m.id);

        if (!materia) {
          return res.status(400).json({
            error: `Materia ${m.id} no existe`
          });
        }

        await alumno.addMateria(materia, {
          through: {
            anio: m.anio,
            aprobada: m.aprobada ?? null
          }
        });
      }
    }

    res.json({ id: parseInt(id) });

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ha ocurrido un error al actualizar los datos.' });
  }
});

app.delete('/alumnos/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const unAlumno = await Alumno.findOne({ where: { id } });
    if (!unAlumno) {
      return res.status(404).json({ error: 'Alumno no encontrado' });
    }
    //elimina relaciones en tabla intermedia
    await unAlumno.setMaterias([]);
    await unAlumno.destroy();
    res.json('ok');
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/materias', async (req, res) => {
  const data = await Materia.findAll()
  res.json(data)
});

app.get('/materias/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const unaMateria = await Materia.findByPk(id, {
      include: {
        association: 'alumnos',
        through: {
          attributes: ['anio', 'aprobada']
        }
      }
    });
    if (unaMateria === null) {
      return res.status(404).json({ error: `No se encontró la materia con ID ${id}.` });
    } else {
      res.json(unaMateria);
    }
  } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Ha ocurrido un error al ejecutar la consulta.' });
    }
});

app.post('/materias/', async (req, res) => {
  try {
    const unaMateriaValidada = await Materia.create(req.body);
    res.json({id: unaMateriaValidada.id});
  } catch (error) {
    console.error(error);
    res.status(409).json({ errores: error.errors?.map(e => e.message) });
  }
});

app.patch('/materias/:id', async (req, res) => {
  
  try {
    //Captura de parametros y datos. El id que viene en la URL y los nuevos datos que envias en el JSON.
    const { id } = req.params;
    const unaMateria = req.body;
    const [affectedRows] = await Materia.update(
      unaMateria,
      { where: { id } }
    );

    if (affectedRows === 0) {
      return res.status(404).json({ error: `No se encontró la materia con ID ${id}.` });
    } else {
      res.json({ id: parseInt(id) });
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Ha ocurrido un error al actualizar los datos.' });
  }
});

app.delete('/materias/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const unaMateria = await Materia.findOne({ where: { id } });
    if (!unaMateria) {
      return res.status(404).json({ error: 'Materia no encontrada' });
    }
    await unaMateria.setAlumnos([]);
    await unaMateria.destroy();
    res.json('ok');
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/cursadas', async (req, res) => {
    const data = await Cursada.findAll()
    res.json(data)
});

app.patch('/cursadas/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { aprobada } = req.body;

    if (typeof aprobada !== 'boolean') {
      return res.status(400).json({ error: 'Debe enviar aprobada: true o false' });
    }

    const c = await Cursada.findByPk(id);

    if (!c) {
      return res.status(404).json({ error: `No se encontró la cursada con ID ${id}.` });
    }

    if (c.aprobada === aprobada) {
      return res.status(400).json({ error: 'La cursada ya tiene ese estado.' });
    }

    c.aprobada = aprobada;
    await c.save();

    res.json(c);

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error al actualizar.' });
  }
});

app.delete('/cursadas/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const unaCursada = await Cursada.findOne({ where: { id } });
    if (!unaCursada) {
      return res.status(404).json({ error: 'Cursada no encontrada' });
    }
    await unaCursada.destroy();
    res.json('ok');
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Internal server error' });
  }
});