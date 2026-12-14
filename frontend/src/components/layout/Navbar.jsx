import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Search, Bell, LogOut, User, Menu, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

function canOpenDashboard(user) {
  return Boolean(user?.roles?.some((role) => ['Administrador', 'Gestor de proyectos', 'Supervisor', 'Auditor'].includes(role)));
}

function canOpenCashier(user) {
  return Boolean(user?.roles?.some((role) => ['Administrador', 'Taquillero'].includes(role)));
}

export default function Navbar() {
  const navigate = useNavigate();
  const { isAuthenticated, user, signOut } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const canViewDashboard = canOpenDashboard(user);
  const canViewCashier = canOpenCashier(user);

  return (
    <nav
      id="main-nav"
      className="relative bg-black/80 backdrop-blur-md shadow-lg border-b border-gold/30 sticky top-0 z-50 px-6 py-3 flex items-center justify-between transition-all duration-300"
    >
      <div className="flex items-center space-x-3 cursor-pointer" onClick={() => navigate('/')}>
        <svg
          className="w-11 h-11 text-gold transform hover:scale-105 transition-transform duration-200"
          viewBox="380 400 500 430"
          fill="currentColor"
        >
          <path d="M845.199951,805.175598   C845.199951,805.175598 845.240479,805.266663 845.870789,805.034058   C847.560120,801.724976 850.447266,798.508179 850.710754,795.089233   C851.457336,785.401917 851.130371,775.631836 851.424072,765.108215   C851.347900,763.767883 851.271667,762.427490 851.464966,760.304993   C851.379089,743.509277 851.293213,726.713562 851.397766,709.162109   C851.329285,708.131958 851.260864,707.101807 851.482300,705.313599   C851.376526,701.182922 851.270752,697.052307 851.365295,692.072205   C851.277100,690.048340 851.188904,688.024475 850.955811,685.202087   C849.371033,684.926697 847.785889,684.411194 846.201477,684.413208   C831.083679,684.432373 815.966187,684.575562 800.848450,684.611633   C780.741638,684.659668 760.634033,684.584900 740.529114,684.786621   C739.178345,684.800171 736.749878,686.634460 736.689331,687.725525   C736.368835,693.500122 736.646179,699.307861 736.515198,705.995300   C736.587219,712.295288 736.659241,718.595337 736.399536,725.610107   C735.940613,734.197083 735.941040,734.069824 744.283936,734.097107   C754.884827,734.131775 765.485046,734.398743 776.475769,735.070618   C776.792969,735.353088 777.110168,735.635620 777.504395,736.862427   C777.141235,742.939270 776.778015,749.016052 775.896606,755.390381   C775.622253,755.677063 775.347839,755.963806 774.190430,756.410767   C771.110779,756.762817 768.031189,757.114807 764.058411,757.289917   C760.724976,757.358337 757.391541,757.426819 753.219971,757.202759   C751.461243,757.293884 749.702515,757.384949 747.032043,757.284912   C738.707092,757.351074 730.382141,757.417236 721.234253,757.191956   C716.459351,757.071472 711.684387,756.951050 706.327087,756.374817   C705.373169,755.610107 704.419250,754.845398 703.312927,753.247559   C702.961121,751.307495 702.308228,749.368286 702.303101,747.427307   C702.234558,721.779724 702.250366,696.131897 702.261597,670.484131   C702.264587,663.624329 704.427795,661.223206 711.297607,660.521423   C713.112793,660.335938 714.957520,660.413940 716.788635,660.414490   C759.757812,660.428040 802.726990,660.450256 845.696167,660.455750   C847.461426,660.455994 849.226685,660.309998 851.062073,660.229065   C851.062073,645.759888 851.247742,631.803894 850.885925,617.862061   C850.822937,615.435974 848.449707,613.069824 846.851074,610.117859   C845.436279,609.300720 844.021484,608.483582 841.985779,607.163635   C840.009399,606.965393 838.034058,606.608765 836.056458,606.595459   C825.566528,606.525024 815.076050,606.523926 804.585754,606.529541   C753.632935,606.556946 702.680054,606.560730 651.727356,606.662659   C643.756104,606.678650 637.140869,609.553528 632.918457,617.413025   C632.727844,617.695190 632.635742,618.006470 632.123230,618.859070   C631.154724,622.502686 629.355164,626.143494 629.342712,629.790466   C629.165100,681.720886 629.217041,733.652100 629.278564,785.583069   C629.281067,787.698486 629.922363,789.813110 630.191467,792.637390   C630.596619,793.743530 631.001831,794.849731 631.410706,796.645996   C634.568848,800.162781 637.726990,803.679565 641.352844,807.699280   C642.825684,808.336121 644.298523,808.972900 646.338379,810.087036   C649.591064,810.167969 652.843750,810.248840 656.960083,810.525391   C659.608948,810.440247 662.257812,810.355103 665.808350,810.586548   C682.904358,810.484863 700.000366,810.383179 717.966614,810.492798   C720.946594,810.427490 723.926575,810.362122 727.808472,810.612915   C745.270569,810.625488 762.732788,810.671997 780.194763,810.633362   C786.828857,810.618713 793.462585,810.408386 800.942627,810.502319   C803.263855,810.464661 805.585083,810.427002 808.795166,810.702332   C812.229065,810.582947 815.663025,810.463501 819.957581,810.553345   C822.607178,810.477478 825.256714,810.401550 828.762756,810.653137   C833.814270,810.485413 839.075500,811.155090 843.577332,806.958557   C843.866882,806.818054 844.044312,806.590149 844.672546,806.139160   C844.879822,805.828552 845.087097,805.517944 845.199951,805.175598   M629.499756,543.309021   C582.394470,543.151550 535.289185,542.994080 488.183899,542.836670   C488.119659,542.197571 488.055389,541.558472 487.991150,540.919434   C489.466034,540.511902 490.921356,540.003723 492.418976,539.713379   C501.573517,537.938782 510.749481,536.273254 519.896606,534.461609   C558.937439,526.729248 597.976746,518.988403 637.004822,511.191681   C665.418091,505.515533 693.808655,499.725677 722.216980,494.024811   C760.739624,486.294250 799.259766,478.549866 837.810608,470.962006   C842.071899,470.123291 843.453613,468.313324 842.542114,464.115509   C840.493408,454.680176 838.639954,445.202087 836.747620,435.733307   C835.020935,427.093323 830.658691,423.905365 821.808350,425.412811   C814.101501,426.725586 806.472229,428.488281 798.795410,429.984070   C759.254456,437.688446 719.679688,445.222443 680.174072,453.103516   C641.807373,460.757324 603.521301,468.814178 565.179260,476.592407   C530.116943,483.705261 495.034851,490.720764 459.946198,497.702515   C442.812256,501.111694 425.668152,504.482452 408.477844,507.589478   C402.052826,508.750793 399.407196,511.693176 400.657928,518.131897   C401.737061,523.687317 402.935791,529.232483 404.397461,534.697815   C407.420044,545.999451 409.815521,557.324097 408.952454,569.163818   C408.578186,574.298279 408.937866,579.488586 409.015839,584.652771   C409.079193,588.846436 410.776947,590.941162 415.454285,590.710754   C421.932709,590.391602 428.443787,590.787109 434.940948,590.790527   C525.579773,590.838623 616.218567,590.873718 706.857361,590.907593   C727.018616,590.915100 747.179871,590.904358 767.341125,590.903992   C792.668396,590.903503 817.995728,590.941406 843.322876,590.879517   C849.364014,590.864746 851.545654,589.045105 851.599731,584.017334   C851.730591,571.854797 851.610840,559.689392 851.769470,547.527466   C851.812256,544.247620 850.662231,543.219482 847.402283,543.280640   C835.080627,543.512085 822.754028,543.591187 810.429810,543.549866   C784.772888,543.463867 759.116455,543.161316 733.459656,543.137695   C699.139832,543.106079 664.819885,543.254578 629.499756,543.309021   M534.500122,757.291809   C519.835938,757.268555 505.171570,757.283386 490.507721,757.205200   C483.736847,757.169067 481.107941,754.527344 481.113678,747.776001   C481.135712,721.782349 481.194061,695.788696 481.284637,669.795166   C481.307251,663.302246 483.750488,660.664673 490.284271,660.405518   C496.107330,660.174561 501.946106,660.329468 507.777924,660.330078   C540.603333,660.333496 573.428833,660.297913 606.253906,660.409912   C609.914368,660.422424 611.153259,659.324219 611.108154,655.561890   C610.930481,640.733887 610.963806,625.901062 611.145691,611.072754   C611.189697,607.485352 609.943481,606.569214 606.506592,606.608826   C592.844543,606.766541 579.179138,606.634094 565.515015,606.630127   C516.857727,606.616028 468.200470,606.601562 419.543182,606.612366   C412.847992,606.613892 411.171753,607.611938 409.859772,614.116882   C408.952148,618.616821 408.985077,623.351624 408.981171,627.981750   C408.936707,680.638672 408.941254,733.295715 409.009735,785.952515   C409.017609,791.999512 410.209137,797.672913 414.307007,802.648193   C419.910522,809.451416 427.377655,810.773499 435.396118,810.790833   C449.049744,810.820312 462.703796,810.633850 476.357605,810.638000   C519.515076,810.651062 562.672668,810.674255 605.829834,810.814514   C609.636169,810.826904 611.108337,809.846558 611.059509,805.752686   C610.890381,791.592834 610.892029,777.422668 611.282593,763.268921   C611.421082,758.248962 609.604248,757.179077 604.987244,757.217163   C581.826233,757.408386 558.662720,757.297485 534.500122,757.291809   z" />
        </svg>
        <span className="text-2xl font-black tracking-wider text-gold drop-shadow-[0_2px_4px_rgba(0,0,0,0.4)]">CINEGOLD</span>
      </div>

      <div className="hidden md:flex items-center space-x-8">
        <NavLink to="/" className={({ isActive }) => `font-extrabold uppercase tracking-widest text-[15px] transition-all duration-300 hover:scale-105 ${isActive ? 'text-gold drop-shadow-[0_0_8px_rgba(255,215,0,0.6)]' : 'text-gray-200 hover:text-gold'}`}>Inicio</NavLink>
        <NavLink to="/cartelera" className={({ isActive }) => `font-extrabold uppercase tracking-widest text-[15px] transition-all duration-300 hover:scale-105 ${isActive ? 'text-gold drop-shadow-[0_0_8px_rgba(255,215,0,0.6)]' : 'text-gray-200 hover:text-gold'}`}>Cartelera</NavLink>
        <NavLink to="/preventa" className={({ isActive }) => `font-extrabold uppercase tracking-widest text-[15px] transition-all duration-300 hover:scale-105 ${isActive ? 'text-gold drop-shadow-[0_0_8px_rgba(255,215,0,0.6)]' : 'text-gray-200 hover:text-gold'}`}>Preventa</NavLink>
        <NavLink to="/promociones" className={({ isActive }) => `font-extrabold uppercase tracking-widest text-[15px] transition-all duration-300 hover:scale-105 ${isActive ? 'text-gold drop-shadow-[0_0_8px_rgba(255,215,0,0.6)]' : 'text-gray-200 hover:text-gold'}`}>Promociones</NavLink>
        <NavLink to="/DulceriaPage" className={({ isActive }) => `font-extrabold uppercase tracking-widest text-[15px] transition-all duration-300 hover:scale-105 ${isActive ? 'text-gold drop-shadow-[0_0_8px_rgba(255,215,0,0.6)]' : 'text-gray-200 hover:text-gold'}`}>Dulceria</NavLink>
        <NavLink to="/contacto" className={({ isActive }) => `font-extrabold uppercase tracking-widest text-[15px] transition-all duration-300 hover:scale-105 ${isActive ? 'text-gold drop-shadow-[0_0_8px_rgba(255,215,0,0.6)]' : 'text-gray-200 hover:text-gold'}`}>Contacto</NavLink>
        <NavLink to="/CinegoldPlusPage" className={({ isActive }) => `font-extrabold uppercase tracking-widest text-[15px] transition-all duration-300 hover:scale-105 ${isActive ? 'text-gold drop-shadow-[0_0_8px_rgba(255,215,0,0.6)]' : 'text-gray-200 hover:text-gold'}`}>CinegoldPlus</NavLink>
        {canViewDashboard ? (
          <NavLink to="/dashboard" className={({ isActive }) => `text-sm font-extrabold uppercase tracking-widest transition-all duration-300 hover:scale-105 ${isActive ? 'text-gold underline drop-shadow-[0_0_8px_rgba(255,215,0,0.6)]' : 'text-gray-400 hover:text-gold hover:underline'}`}>Panel Administrativo</NavLink>
        ) : null}
        {canViewCashier ? <NavLink to="/taquilla" className={({ isActive }) => `text-sm font-extrabold uppercase tracking-widest transition-all duration-300 hover:scale-105 ${isActive ? 'text-gold underline' : 'text-gray-400 hover:text-gold'}`}>Taquilla</NavLink> : null}
        {user?.roles?.includes('Cliente') ? <NavLink to="/mis-boletos" className={({ isActive }) => `text-sm font-extrabold uppercase tracking-widest transition-all duration-300 hover:scale-105 ${isActive ? 'text-gold underline' : 'text-gray-400 hover:text-gold'}`}>Mis boletos</NavLink> : null}
      </div>

      <button aria-label={mobileOpen ? 'Cerrar menú' : 'Abrir menú'} onClick={() => setMobileOpen((open) => !open)} className="ml-auto mr-4 text-[#C5A03A] md:hidden">
        {mobileOpen ? <X size={24} /> : <Menu size={24} />}
      </button>

      {mobileOpen ? <div className="absolute left-0 right-0 top-full flex flex-col border-b border-gold/30 bg-black/95 px-6 py-4 shadow-xl md:hidden">
        {[['Inicio','/'],['Cartelera','/cartelera'],['Preventa','/preventa'],['Promociones','/promociones'],['Dulcería','/DulceriaPage'],['Contacto','/contacto'],['Cinegold Plus','/CinegoldPlusPage']].map(([label,path]) => <NavLink key={path} to={path} onClick={() => setMobileOpen(false)} className="border-b border-white/10 py-3 text-xs font-black uppercase tracking-widest text-gray-200">{label}</NavLink>)}
        {isAuthenticated && user?.roles?.includes('Cliente') ? <NavLink to="/mis-boletos" onClick={() => setMobileOpen(false)} className="border-b border-white/10 py-3 text-xs font-black uppercase tracking-widest text-[#C5A03A]">Mis boletos</NavLink> : null}
        {canViewCashier ? <NavLink to="/taquilla" onClick={() => setMobileOpen(false)} className="border-b border-white/10 py-3 text-xs font-black uppercase tracking-widest text-[#C5A03A]">Taquilla</NavLink> : null}
        {user?.roles?.includes('Administrador') ? <><NavLink to="/dashboard" onClick={() => setMobileOpen(false)} className="border-b border-white/10 py-3 text-xs font-black uppercase tracking-widest text-[#C5A03A]">Panel administrativo</NavLink><NavLink to="/dashboard/reportes" onClick={() => setMobileOpen(false)} className="border-b border-white/10 py-3 text-xs font-black uppercase tracking-widest text-gray-200">Reportes</NavLink><NavLink to="/dashboard/usuarios" onClick={() => setMobileOpen(false)} className="border-b border-white/10 py-3 text-xs font-black uppercase tracking-widest text-gray-200">Usuarios y roles</NavLink><NavLink to="/dashboard/operaciones" onClick={() => setMobileOpen(false)} className="py-3 text-xs font-black uppercase tracking-widest text-gray-200">Inventario y combos</NavLink></> : null}
      </div> : null}

      <div className="flex items-center space-x-6">
        <button className="text-gray-300 hover:text-gold transition-colors">
          <Search size={20} strokeWidth={2.5} />
        </button>

        {isAuthenticated ? (
          <>
            <button className="text-gray-300 hover:text-gold transition-colors relative">
              <Bell size={20} strokeWidth={2.5} />
              <span className="absolute -top-1 -right-1 w-2 h-2 bg-red-600 rounded-full"></span>
            </button>
            <div className="flex items-center space-x-3 border-l border-gold/30 pl-4">
              <button
                onClick={() => navigate(canViewDashboard ? '/dashboard' : canViewCashier ? '/taquilla' : user?.roles?.includes('Cliente') ? '/mis-boletos' : '/cartelera')}
                className="text-gray-200 hover:text-gold font-bold uppercase text-sm tracking-wide transition-colors flex items-center space-x-1"
              >
                <User size={18} strokeWidth={2.5} />
                <span className="hidden md:inline-block pl-1">{user?.nombre || 'Mi Perfil'}</span>
              </button>
              <button
                onClick={() => {
                  signOut();
                  navigate('/');
                }}
                className="text-gray-400 hover:text-red-500 transition-colors"
                title="Cerrar Sesión"
              >
                <LogOut size={20} strokeWidth={2.5} />
              </button>
            </div>
          </>
        ) : (
          <div className="relative group overflow-hidden rounded-lg p-[1.5px] drop-shadow-[0_0_8px_rgba(255,165,0,0.4)] transition-transform duration-300 ease-out group-hover:scale-105">
            <div className="absolute inset-[-150%] animate-[spin_5s_linear_infinite] blur-[2px] bg-[conic-gradient(from_0deg,#FFD700,#FFA500,#FF4500,#FF0000,#FF4500,#00BFFF,#FF4500,#FFA500,#FFD700)]"></div>
            <button
              id="btn-login"
              onClick={() => navigate('/login')}
              className="relative flex items-center justify-center bg-gradient-to-r from-gold to-gold-dark text-slate-950 font-bold px-5 py-2 rounded-md transition-all text-sm w-full"
            >
              Iniciar Sesión
            </button>
          </div>
        )}
      </div>
    </nav>
  );
}
