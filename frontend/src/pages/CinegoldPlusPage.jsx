import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';

export default function CinegoldPlusPage() {
  const navigate = useNavigate();

  const containerVariants = {
    hidden: { opacity: 0 },
    show: { opacity: 1, transition: { staggerChildren: 0.2, delayChildren: 0.1 } },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 50, scale: 0.95 },
    show: { opacity: 1, y: 0, scale: 1, transition: { type: 'spring', stiffness: 200, damping: 20 } },
  };

  return (
    <div className="min-h-screen bg-[#050505] selection:bg-[#D4AF37] selection:text-black overflow-hidden relative cursor-none md:cursor-auto pb-32">
      <div className="relative w-full max-w-[1920px] mx-auto px-6 md:px-16 pt-32 pb-20 flex flex-col lg:flex-row items-center justify-between gap-16 z-10">
        <div className="flex-1 text-left">
          <motion.div initial={{ x: -100, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 100, delay: 0.2 }}>
            <span className="inline-block bg-[#D4AF37] text-black px-4 py-2 font-black text-sm uppercase tracking-[0.25em] mb-6 shadow-[4px_4px_0_white] rounded-none">
              Programa de Lealtad Premium
            </span>
            <h1 className="text-6xl md:text-8xl lg:text-9xl font-black text-white tracking-tighter leading-none comic-title mb-8">
              CINEGOLD <br /> <span className="text-transparent bg-clip-text bg-[linear-gradient(90deg,#CC7722,#FFB800,#FFFFFF)]">PLUS</span>
            </h1>
            <p className="text-xl md:text-2xl font-bold text-white/80 max-w-2xl mb-10 leading-tight">
              PROGRAMA DE MEMBRESÍA OPCIONAL. SER CLIENTE TE PERMITE RESERVAR Y PAGAR; LA MEMBRESÍA NO CAMBIA EL PROCESO DE COMPRA.
            </p>
          </motion.div>
        </div>

        <motion.div className="flex-1 w-full max-w-lg perspective-1000" initial={{ opacity: 0, scale: 0.8, rotateY: 45 }} animate={{ opacity: 1, scale: 1, rotateY: 0 }} transition={{ type: 'spring', duration: 1.5, delay: 0.4 }} whileHover={{ rotateY: 15, rotateX: 10, scale: 1.05 }}>
          <div className="w-full aspect-[1.6/1] bg-[#111] p-8 flex flex-col justify-between shadow-[16px_16px_0_#D4AF37] rounded-none border-4 border-[#D4AF37] relative overflow-hidden group">
            <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
            <div className="flex justify-between items-start z-10">
              <h2 className="text-3xl font-black text-white tracking-tighter comic-title">CINEGOLD</h2>
              <span className="bg-white text-black px-2 py-1 text-xs font-black uppercase tracking-widest shadow-[2px_2px_0_#D4AF37]">PLUS +</span>
            </div>
            <div className="z-10">
              <div className="w-12 h-8 bg-gradient-to-r from-yellow-600 to-yellow-400 mb-4 rounded-none shadow-[2px_2px_0_black]"></div>
              <p className="text-[#D4AF37] font-mono text-xl md:text-2xl tracking-[0.2em] mb-2 shadow-black drop-shadow-md">**** **** **** 9284</p>
              <div className="flex justify-between text-white/60 text-xs font-black uppercase tracking-widest">
                <span>Válida por 1 Año</span>
                <span>Categoría ilustrativa</span>
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      <div className="max-w-[1920px] mx-auto px-6 md:px-16 py-20 relative z-20">
        <div role="status" className="mb-10 border border-amber-500/40 bg-amber-950/30 p-5 text-sm font-bold leading-6 text-amber-100">
          Cliente es tu cuenta para iniciar sesión y reservar. Regular, VIP y Gold son categorías de membresía: todos usan el mismo checkout y los mismos medios disponibles. Actualmente puedes pagar en taquilla; el pago en línea, los descuentos de membresía y el cashback aún no están habilitados.
        </div>
        <motion.div variants={containerVariants} initial="hidden" whileInView="show" viewport={{ once: true, margin: '-100px' }} className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <motion.div variants={itemVariants} className="bg-white p-8 shadow-[12px_12px_0_#D4AF37] transition-transform hover:-translate-y-2">
            <h3 className="text-5xl font-black text-black mb-4 comic-title tracking-tighter">7.5%</h3>
            <h4 className="text-xl font-black text-black uppercase mb-4 tracking-widest">Cashback Directo</h4>
            <p className="text-black/80 font-bold leading-relaxed">Beneficio anunciado para Cinegold Plus. La acumulación automática de saldo todavía no está habilitada.</p>
          </motion.div>
          <motion.div variants={itemVariants} className="bg-[#D4AF37] p-8 shadow-[12px_12px_0_white] transition-transform hover:-translate-y-2">
            <h3 className="text-5xl font-black text-black mb-4 comic-title tracking-tighter">24/7</h3>
            <h4 className="text-xl font-black text-black uppercase mb-4 tracking-widest">Beneficios Diarios</h4>
            <p className="text-black/90 font-bold leading-relaxed">Las promociones por categoría todavía no se aplican automáticamente en taquilla ni en dulcería.</p>
          </motion.div>
          <motion.div variants={itemVariants} className="bg-[#111] border-2 border-[#D4AF37] p-8 shadow-[12px_12px_0_#D4AF37] transition-transform hover:-translate-y-2">
            <h3 className="text-5xl font-black text-white mb-4 comic-title tracking-tighter">365</h3>
            <h4 className="text-xl font-black text-[#D4AF37] uppercase mb-4 tracking-widest">Días de Vigencia</h4>
            <p className="text-white/80 font-bold leading-relaxed">La vigencia de un año se calculará cuando esté disponible la activación de membresía con pago verificado.</p>
          </motion.div>
        </motion.div>
      </div>

      <div className="w-full bg-white py-24 px-6 md:px-16 my-20">
        <div className="max-w-[1920px] mx-auto">
          <h2 className="text-5xl md:text-7xl font-black text-black uppercase tracking-tighter comic-title leading-none mb-16 text-center md:text-left">
            REGLAS DEL JUEGO
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
            <div className="flex gap-6 items-start">
              <span className="text-6xl font-black text-transparent bg-clip-text bg-[linear-gradient(45deg,#000,#555)] comic-title">01</span>
              <div>
                <h4 className="text-2xl font-black text-black uppercase mb-2">Adquisición</h4>
                <p className="font-bold text-gray-800">Una cuenta Cliente es suficiente para reservar y pagar en taquilla. El pago en línea se habilitará cuando se configure el proveedor.</p>
              </div>
            </div>
            <div className="flex gap-6 items-start">
              <span className="text-6xl font-black text-transparent bg-clip-text bg-[linear-gradient(45deg,#000,#555)] comic-title">02</span>
              <div>
                <h4 className="text-2xl font-black text-black uppercase mb-2">Beneficios pendientes</h4>
                <p className="font-bold text-gray-800">Miembro describe una categoría de membresía. No es otro tipo de cuenta ni requiere una forma de pago diferente.</p>
              </div>
            </div>
            <div className="flex gap-6 items-start">
              <span className="text-6xl font-black text-transparent bg-clip-text bg-[linear-gradient(45deg,#000,#555)] comic-title">03</span>
              <div>
                <h4 className="text-2xl font-black text-black uppercase mb-2">Activación Digital</h4>
                <p className="font-bold text-gray-800">La activación queda pendiente hasta que el sistema pueda validar el pago y el código de recibo.</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 relative z-20">
        <motion.div initial={{ opacity: 0, y: 50 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ type: 'spring', stiffness: 100 }} className="bg-[#111] p-8 md:p-12 shadow-[16px_16px_0_#D4AF37]">
          <div className="mb-10">
            <h2 className="text-4xl md:text-5xl font-black text-white uppercase tracking-tighter comic-title mb-4">ACTIVACIÓN DE MEMBRESÍA</h2>
            <p className="text-[#D4AF37] font-bold uppercase tracking-widest text-sm">La activación automática no está disponible porque Cinegold todavía no valida los recibos.</p>
          </div>
          <p className="text-sm leading-6 text-gray-300">No ingreses aquí códigos de recibo ni contraseñas. Esta sección no modifica tu cuenta ni otorga una categoría VIP/Gold. Puedes usar una cuenta Cliente para seleccionar asientos y pagar normalmente.</p>
          <button type="button" onClick={() => navigate('/login')} className="mt-8 bg-[#D4AF37] px-7 py-4 text-xs font-black uppercase tracking-widest text-black shadow-[6px_6px_0_white] hover:bg-white">Iniciar sesión o registrarme</button>
        </motion.div>
      </div>
    </div>
  );
}
