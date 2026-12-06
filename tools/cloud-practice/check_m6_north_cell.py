"""Walk from the M6 west gateway into the interpreted north-row cell and back."""
from check_m7_north_cell import main

if __name__=='__main__':
    main(building='M6',axis_z=3,x_points=(-5.9,-6.95,-7.98),
         gate='west-gate',court='brick-court',source='21765.pdf')
