/*
 * The FreeType modules of tools/leve/ft/leveft.c (item L6l2): those of the desktop app's Qt (qtbase's
 * src/3rdparty/freetype/include/freetype/config/ftmodule.h) that read a TrueType or a CFF font's outlines, in its order.
 */
FT_USE_MODULE( FT_Module_Class, autofit_module_class )
FT_USE_MODULE( FT_Driver_ClassRec, tt_driver_class )
FT_USE_MODULE( FT_Driver_ClassRec, cff_driver_class )
FT_USE_MODULE( FT_Module_Class, psaux_module_class )
FT_USE_MODULE( FT_Module_Class, psnames_module_class )
FT_USE_MODULE( FT_Module_Class, pshinter_module_class )
FT_USE_MODULE( FT_Module_Class, sfnt_module_class )
