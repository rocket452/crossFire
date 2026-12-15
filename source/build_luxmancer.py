"""Dawnlight vestments, fitted to the licensed hero skeleton."""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_volt_armor as armor
from build_volt_armor import blend, fixed, loft, plate, surface, Vector

# Group the gold by finish. The runtime illuminates these same materials in place.
armor.MATERIALS.update({
    'rubber': ('111934', .65, 0), 'navy': ('142e83', .54, 0),
    'blue': ('204ec4', .48, 0), 'silver': ('fff9ed', .4, 0),
    'silver edge': ('b9c6e0', .43, 0), 'shadow': ('0d1022', .75, 0),
    'pearl': ('fffefe', .47, .09), 'ivory': ('fcf4e6', .64, 0),
    'royal': ('1539ac', .69, 0), 'gold': ('ffa914', .38, .11),
    'gold edge': ('ffcd51', .33, .14), 'sun': ('ffcf54', .31, .32)
})
head, chest, pelvis = 'B_Head', 'B_Spine2', 'B_Pelvis'


def star(x, y, z, radius, bone, *, back=False, rays=8):
    points = [(x, y, z + (-1 if back else 1)*radius*.31)]
    faces = []
    for i in range(2*rays):
        a = math.pi*i/rays
        r = radius*(.33 if i%2 else .74 if rays==8 and i%4 else 1)
        dy = 1.18*r*math.sin(a)
        points.append((x+r*math.cos(a), y+dy, z+.21*dy if back else z))
        face = [0, i+1, (i+1)%(2*rays)+1]
        faces.append((face[::-1] if back else face, 'gold' if i%2 else 'sun'))
    surface(points, faces, fixed(bone))


def mask():
    # Smooth tapered oval. Shared normals keep the pearl finish continuous,
    # including at the chin where the contour pulls forward from the neck.
    rows = [(1.535,.012,.016,.137), (1.555,.050,.050,.127),
            (1.605,.088,.083,.111), (1.676,.109,.099,.098),
            (1.736,.103,.093,.091), (1.783,.073,.067,.085),
            (1.805,.024,.027,.084)]
    loft([(y,0,z,rx,rz) for y,rx,rz,z in rows], ['pearl']*(len(rows)-1),
         fixed(head), facets=16)
    normals = {}
    for p, n, _ in armor.geometry['pearl']:
        normals.setdefault(p, Vector((0,0,0)))
        normals[p] += Vector(n)
    armor.geometry['pearl'] = [(p, tuple(normals[p].normalized()), w)
                               for p, _, w in armor.geometry['pearl']]


def hood():
    outline = [(0,1.852,.145),(.102,1.81,.125),(.17,1.69,.115),
               (.206,1.595,.112),(.103,1.524,.135),(0,1.495,.143),
               (-.103,1.524,.135),(-.206,1.595,.112),(-.17,1.69,.115),(-.102,1.81,.125)]
    points, faces = [], []
    n = len(outline)
    for scale, depth, rise in [(.67,-.125,0),(.86,.022,0),(1,0,0),
                               (1.02,-.068,.01),(.94,-.162,.012),
                               (.70,-.235,.008),(.35,-.28,0)]:
        points += [(x*scale,1.67+(y-1.67)*scale+rise,z+depth) for x,y,z in outline]
    for row, mat in enumerate(['shadow','gold edge','silver','ivory','ivory','ivory']):
        for i in range(n):
            a,b = row*n+i,row*n+(i+1)%n
            faces.append(([a,b,b+n,a+n],mat))
    faces.extend([(list(reversed(range(n))),'shadow'),(list(range(6*n,7*n)),'ivory')])
    surface(points,faces,fixed(head))
    mask()
    plate([(-.047,1.827,.159),(0,1.907,.119),(.047,1.827,.159),(0,1.782,.17)],
          'gold edge','gold',head,ridge=(0,1.83,.19))
    for side in (-1,1):
        loft([(.15,-.01,1.679,.057,.06),(.18,-.01,1.679,.055,.059),
              (.197,-.01,1.679,.048,.051),(.2,-.01,1.679,.029,.031)],
             ['navy','silver','gold'],fixed(head),axis='x',side=side)


def robe_weights(v):
    if v.y < 1.18:
        return blend(v.y,.98,1.18,pelvis,'B_Spine1')
    return blend(v.y,1.18,1.39,'B_Spine1',chest)


def stole(side, thigh):
    # The hanging ends follow the corresponding leg during the run cycle.
    def weights(v):
        return blend(v.y,.78,.99,thigh,pelvis) if v.y<.99 else robe_weights(v)
    points, faces = [], []
    for row,(x,y,z,w,tip) in enumerate([
            (.116,1.477,.124,.042,0),(.131,1.335,.146,.043,0),
            (.106,1.164,.119,.039,0),(.097,.99,.133,.04,0),
            (.104,.829,.138,.048,0),(.119,.623,.156,.06,.025),
            (.12,.602,.157,.061,.025)]):
        for k in (-1,-.8,.8,1):
            points.append((side*(x+w*k),y+tip*k,z-.009*k))
        if row:
            for col in range(3):
                i = 4*(row-1)+col
                face = [i,i+4,i+5,i+1]
                faces.append((face if side>0 else face[::-1],
                              'royal' if col==1 and row<6 else 'gold edge'))
    surface(points,faces,weights)
    star(side*.113,.711,.167,.035,thigh,rays=4)


def mantle():
    loft([(.84,0,0,.068,.065),(.946,0,0,.146,.094),(1.03,0,0,.132,.099),
          (1.16,0,.008,.137,.097),(1.35,0,.009,.187,.124),
          (1.46,0,0,.18,.106),(1.52,0,0,.084,.072)],
         ['navy','gold','ivory','ivory','ivory','silver'],robe_weights)
    plate([(-.06,.987,.128),(0,1.06,.126),(.06,.987,.128),(0,.919,.127)],
          'gold edge','gold',pelvis,ridge=(0,.99,.16))
    loft([(1.435,0,0,.09,.094),(1.5,0,0,.112,.107),(1.546,0,0,.118,.112)],
         ['shadow','shadow'],fixed(chest))
    plate([(-.031,1.503,.123),(.031,1.503,.123),(.029,1.454,.124),(-.029,1.454,.124)],
          'silver','silver edge',chest)
    star(0,1.337,.146,.092,chest)
    for side, prefix in [(1,'B_L_'),(-1,'B_R_')]:
        stole(side,prefix+'Thigh')
        loft([(.071,.002,1.47,.092,.054),(.16,.002,1.47,.14,.068),
              (.242,.002,1.456,.143,.072),(.296,.002,1.417,.118,.059),
              (.313,.002,1.398,.109,.056)],['ivory','silver','ivory','gold edge'],
             fixed(chest),axis='x',side=side)
        loft([(.155,.133,-.026,.112,.106),(.18,.133,-.026,.113,.108),
              (.205,.133,-.024,.112,.106)],['silver','gold'],fixed(prefix+'Calf'),side=side)


def cape():
    # Two outward-facing fabrics share the same folded profile. From behind,
    # the chase camera sees the white mantle, sun insignia and golden hem.
    for side in (-1,1):
        points,faces = [],[]
        for row,(y,w,z,split,tip) in enumerate([
                (1.49,.186,-.123,0,0),(1.369,.201,-.163,0,0),
                (1.18,.199,-.192,0,0),(.98,.226,-.229,0,.003),
                (.75,.284,-.322,.014,.01),(.49,.376,-.431,.04,.053),
                (.419,.403,-.446,.063,.087),(.387,.412,-.454,.067,.09)]):
            for t,fold in [(0,0),(.08,0),(.49,.015),(.74,.072),(.93,.099),(1,.11)]:
                points.append((side*(split+(w-split)*t),y+tip*t,z+fold))
            if row:
                for col in range(5):
                    i = (row-1)*6+col
                    face = [i,i+1,i+7,i+6]
                    if side<0:
                        face.reverse()
                    if row==7 or col==4 or (row>=5 and col==0):
                        faces.append((face,'gold edge'))
                    else:
                        faces.extend([(face,'ivory'),(face[::-1],'blue')])
        surface(points,faces,robe_weights)
    star(0,1.325,-.187,.092,chest,back=True)


def ankle_star(x,y,z,size,bone):
    star(math.copysign(.133,x),.224,.087,.033,bone,rays=4)


armor.limbs(shin_emblem=ankle_star, shell='silver', trim='gold', boot='silver',
            glove=('shadow','rubber'))
hood()
mantle()
cape()
armor.output(*map(Path,sys.argv[sys.argv.index('--')+1:]),name='Luxmancer',
             mesh_name='Dawnlight',double_sided=('gold edge','royal'))
