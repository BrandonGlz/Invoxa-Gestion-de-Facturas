from django.db import models


class EdoUsuario(models.Model):
    codigo = models.CharField(max_length=3, primary_key=True)
    descripcion = models.CharField(max_length=20)

    class Meta:
        db_table = 'edo_usuario'


class EdoProveedor(models.Model):
    codigo = models.CharField(max_length=3, primary_key=True)
    descripcion = models.CharField(max_length=20)

    class Meta:
        db_table = 'edo_proveedor'


class EdoFactura(models.Model):
    codigo = models.CharField(max_length=3, primary_key=True)
    descripcion = models.CharField(max_length=20)

    class Meta:
        db_table = 'edo_factura'


class Persona(models.Model):
    num = models.AutoField(primary_key=True)
    nombre_pila = models.CharField(max_length=20, db_column='nombre_pila')
    prim_apell = models.CharField(max_length=20, db_column='prim_apell')
    seg_apell = models.CharField(max_length=20, db_column='seg_apell')
    correo = models.CharField(max_length=50)

    class Meta:
        db_table = 'persona'


class Rol(models.Model):
    codigo = models.CharField(max_length=3, primary_key=True)
    descripcion = models.CharField(max_length=20)

    class Meta:
        db_table = 'rol'


class CompPago(models.Model):
    num = models.AutoField(primary_key=True)
    fecha = models.DateField()
    monto_pagado = models.DecimalField(max_digits=10, decimal_places=2, db_column='monto_pagado')
    cuenta = models.CharField(max_length=18)
    archivo = models.BinaryField(db_column='archivo')
    archivo_tipo = models.CharField(max_length=100, db_column='archivo_tipo')
    num_usuario = models.ForeignKey(
        'Usuario', on_delete=models.SET_NULL, null=True, blank=True, db_column='num_usuario',
    )
    justificacion = models.TextField(null=True, blank=True, db_column='justificacion')

    class Meta:
        db_table = 'comp_pago'


class Sucursal(models.Model):
    num = models.AutoField(primary_key=True)
    nombre = models.CharField(max_length=20)
    rfc = models.CharField(max_length=13, null=True, blank=True)
    num_celular = models.CharField(max_length=10, db_column='num_celular')
    correo = models.CharField(max_length=50)

    class Meta:
        db_table = 'sucursal'


class Concepto(models.Model):
    num = models.AutoField(primary_key=True)
    descripcion = models.CharField(max_length=60)

    class Meta:
        db_table = 'concepto'


class Usuario(models.Model):
    num = models.AutoField(primary_key=True)
    nombre = models.CharField(max_length=20)
    contrasena = models.CharField(max_length=255, db_column='contraseña')
    persona = models.ForeignKey(Persona, on_delete=models.CASCADE, db_column='persona')
    estado = models.ForeignKey(EdoUsuario, on_delete=models.CASCADE, db_column='estado')
    rol = models.ForeignKey(Rol, on_delete=models.CASCADE, db_column='rol')
    ultimo_acceso = models.DateTimeField(null=True, blank=True, db_column='ultimo_acceso')
    debe_cambiar_contrasena = models.BooleanField(default=False, db_column='debe_cambiar_contrasena')

    class Meta:
        db_table = 'usuario'


class Proveedor(models.Model):
    num = models.AutoField(primary_key=True)
    nombre = models.CharField(max_length=50)
    rfc = models.CharField(max_length=13)
    usuario = models.ForeignKey(Usuario, on_delete=models.CASCADE, db_column='usuario')
    estado = models.ForeignKey(EdoProveedor, on_delete=models.CASCADE, db_column='estado')
    sucursal = models.ForeignKey(Sucursal, on_delete=models.CASCADE, null=True, blank=True, db_column='sucursal')

    class Meta:
        db_table = 'proveedor'


class Contacto(models.Model):
    num = models.AutoField(primary_key=True)
    correo = models.CharField(max_length=50)
    proveedor = models.ForeignKey(Proveedor, on_delete=models.CASCADE, db_column='proveedor')

    class Meta:
        db_table = 'contacto'


class Factura(models.Model):
    num = models.AutoField(primary_key=True)
    uuid = models.CharField(max_length=36, unique=True)
    fecha_emision = models.DateField(db_column='fecha_emision')
    total = models.DecimalField(max_digits=10, decimal_places=2)
    sub_total = models.DecimalField(max_digits=10, decimal_places=2, db_column='sub_total')
    iva = models.DecimalField(max_digits=10, decimal_places=2)
    limite_pago = models.DateField(db_column='limite_pago', null=True, blank=True)
    estado = models.ForeignKey(EdoFactura, on_delete=models.CASCADE, db_column='estado')
    proveedor = models.ForeignKey(Proveedor, on_delete=models.CASCADE, db_column='proveedor')
    factura_pdf = models.BinaryField(db_column='factura_pdf', null=True, blank=True)
    factura_xml = models.BinaryField(db_column='factura_xml', null=True, blank=True)
    comprobante = models.ForeignKey(CompPago, on_delete=models.SET_NULL, null=True, blank=True, db_column='comprobante')

    class Meta:
        db_table = 'factura'


class Reporte(models.Model):
    num = models.AutoField(primary_key=True)
    nombre = models.CharField(max_length=30)
    fecha = models.DateField()
    usuario = models.ForeignKey(Usuario, on_delete=models.CASCADE, db_column='usuario')
    reporte_xlsx = models.BinaryField(db_column='reporte_xlsx', null=True, blank=True)

    class Meta:
        db_table = 'reporte'


class ProgramacionReporte(models.Model):
    num = models.AutoField(primary_key=True)
    frecuencia = models.CharField(max_length=10)
    dia_semana = models.CharField(max_length=10, null=True, blank=True, db_column='dia_semana')
    hora = models.TimeField()
    alcance = models.CharField(max_length=10)
    usuario = models.ForeignKey(Usuario, on_delete=models.CASCADE, db_column='usuario')
    activo = models.BooleanField(default=True)
    ultima_ejecucion = models.DateField(null=True, blank=True, db_column='ultima_ejecucion')

    class Meta:
        db_table = 'programacion_reporte'


class FacturaProveedor(models.Model):
    factura = models.ForeignKey(Factura, on_delete=models.CASCADE, db_column='factura')
    proveedor = models.ForeignKey(Proveedor, on_delete=models.CASCADE, db_column='proveedor')

    class Meta:
        db_table = 'factura_proveedor'
        unique_together = (('factura', 'proveedor'),)


class ReporteFactura(models.Model):
    reporte = models.ForeignKey(Reporte, on_delete=models.CASCADE, db_column='reporte')
    factura = models.ForeignKey(Factura, on_delete=models.CASCADE, db_column='factura')

    class Meta:
        db_table = 'reporte_factura'
        unique_together = (('reporte', 'factura'),)


class ProgramacionReporteProveedor(models.Model):
    programacion = models.ForeignKey(ProgramacionReporte, on_delete=models.CASCADE, db_column='programacion')
    proveedor = models.ForeignKey(Proveedor, on_delete=models.CASCADE, db_column='proveedor')

    class Meta:
        db_table = 'programacion_reporte_proveedor'
        unique_together = (('programacion', 'proveedor'),)


class FacturaConcepto(models.Model):
    num = models.AutoField(primary_key=True)
    factura = models.ForeignKey(Factura, on_delete=models.CASCADE, db_column='factura')
    concepto = models.ForeignKey(Concepto, on_delete=models.CASCADE, db_column='concepto')
    cantidad = models.IntegerField()
    precio_unitario = models.DecimalField(max_digits=10, decimal_places=2, db_column='precio_unitario')
    subtotal = models.DecimalField(max_digits=10, decimal_places=2)

    class Meta:
        db_table = 'factura_concepto'


class FacturaXmlPendiente(models.Model):
    num = models.AutoField(primary_key=True)
    remitente = models.CharField(max_length=255)
    asunto = models.CharField(max_length=255, null=True, blank=True)
    fecha_recepcion = models.DateTimeField()
    motivo_error = models.CharField(max_length=500, db_column='motivo_error')
    xml = models.BinaryField()
    estado = models.CharField(max_length=20, default='pendiente')

    class Meta:
        db_table = 'factura_xml_pendiente'


class ConfiguracionSistema(models.Model):
    num = models.AutoField(primary_key=True)
    razon_social = models.CharField(max_length=50, db_column='razon_social')
    rfc = models.CharField(max_length=13)
    celular = models.CharField(max_length=10)
    correo = models.CharField(max_length=50)
    moneda = models.CharField(max_length=3)
    plazo_pago_dias = models.IntegerField(db_column='plazo_pago_dias')
    dia_corte = models.SmallIntegerField(null=True, blank=True, db_column='dia_corte')
    max_antiguedad_dias = models.IntegerField(null=True, blank=True, db_column='max_antiguedad_dias')

    class Meta:
        db_table = 'configuracion_sistema'