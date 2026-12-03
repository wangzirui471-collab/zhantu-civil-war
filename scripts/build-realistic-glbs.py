"""使用本机 Blender 5.3 批量生成写实高细节重装备三维模型（.blend 与 .glb），输出至 D:/play/国共/model-review。"""
import bpy
import bmesh
import math
from mathutils import Vector, Matrix, Euler
from pathlib import Path

OUT_DIR = Path(r"D:\play\国共\model-review")
OUT_DIR.mkdir(parents=True, exist_ok=True)
bpy.context.preferences.filepaths.save_version = 0


def make_mat(name, rgba, metallic=0.0, roughness=0.72):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
    m.diffuse_color = rgba
    return m


def init_materials():
    return {
        "olive": make_mat("军服灰绿", (0.29, 0.35, 0.24, 1.0), 0.14, 0.64),
        "olive_lt": make_mat("装备灰绿", (0.37, 0.42, 0.29, 1.0), 0.12, 0.60),
        "armor_dk": make_mat("深灰装甲", (0.20, 0.23, 0.21, 1.0), 0.32, 0.54),
        "track": make_mat("履带橡胶", (0.11, 0.12, 0.12, 1.0), 0.12, 0.86),
        "gunmetal": make_mat("枪械烤蓝金属", (0.14, 0.16, 0.19, 1.0), 0.78, 0.32),
        "steel": make_mat("金属亮钢", (0.56, 0.60, 0.64, 1.0), 0.85, 0.26),
        "naval_grey": make_mat("舰艇海灰", (0.46, 0.51, 0.55, 1.0), 0.36, 0.46),
        "naval_lt": make_mat("舰艇浅灰", (0.60, 0.64, 0.68, 1.0), 0.30, 0.50),
        "hull_red": make_mat("舰底防锈红", (0.50, 0.16, 0.13, 1.0), 0.20, 0.60),
        "deck": make_mat("舰艇深甲板", (0.24, 0.26, 0.28, 1.0), 0.20, 0.68),
        "glass": make_mat("座舱玻璃", (0.28, 0.48, 0.58, 1.0), 0.68, 0.16),
        "wood": make_mat("木箱枪托", (0.41, 0.26, 0.13, 1.0), 0.06, 0.66),
        "canvas": make_mat("帆布军篷", (0.51, 0.47, 0.33, 1.0), 0.04, 0.88),
        "brass": make_mat("黄铜金属", (0.76, 0.59, 0.24, 1.0), 0.82, 0.28),
        "red_mark": make_mat("红色标记", (0.74, 0.16, 0.14, 1.0), 0.16, 0.48),
    }


def reset_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for m in list(bpy.data.meshes):
        if m.users == 0:
            bpy.data.meshes.remove(m)
    return init_materials()


def link_mesh_obj(name, bm, mat, smooth=False):
    bm.normal_update()
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = smooth
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    return obj


def add_box(name, center, size, mat, rot=(0.0, 0.0, 0.0), bevel=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= size[0]
        v.co.y *= size[1]
        v.co.z *= size[2]
    if bevel > 0.0:
        bmesh.ops.bevel(bm, geom=bm.edges, offset=bevel, segments=1, affect="EDGES")
    rm = Euler(rot, "XYZ").to_matrix().to_4x4()
    tm = Matrix.Translation(center) @ rm
    bmesh.ops.transform(bm, matrix=tm, verts=bm.verts)
    return link_mesh_obj(name, bm, mat, smooth=False)


def add_prism_yz(name, cx, width, yz_pts, mat, smooth=False):
    """沿 X 轴拉伸二维 (y, z) 多边形截面形成真实斜甲车体或防盾。"""
    bm = bmesh.new()
    hw = width * 0.5
    front = [bm.verts.new((-hw, y, z)) for (y, z) in yz_pts]
    back = [bm.verts.new((hw, y, z)) for (y, z) in yz_pts]
    n = len(yz_pts)
    bm.faces.new(list(reversed(front)))
    bm.faces.new(back)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new([front[i], front[j], back[j], back[i]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(cx, 0.0, 0.0))
    return link_mesh_obj(name, bm, mat, smooth=smooth)


def add_cyl(name, p1, p2, r1, r2, mat, segs=16, cap=True, smooth=True):
    a = Vector(p1)
    b = Vector(p2)
    vec = b - a
    length = vec.length
    if length < 1e-5:
        return None
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=cap,
        cap_tris=False,
        segments=segs,
        radius1=r1,
        radius2=r2,
        depth=length,
    )
    rot_q = vec.normalized().to_track_quat("Z", "Y")
    tm = Matrix.Translation((a + b) * 0.5) @ rot_q.to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=tm, verts=bm.verts)
    return link_mesh_obj(name, bm, mat, smooth=smooth)


def add_loft(name, rings, mat, segs=18, cap=True, smooth=True):
    """rings: [(center_xyz, rx, ry, rz_rot_tuple_or_None)] 截面放样，用于写实流线船体/机身/斜壁铸造炮塔。"""
    bm = bmesh.new()
    ring_verts = []
    for (cx, cy, cz, rx, ry, tilt_x) in rings:
        pts = []
        ct, st = math.cos(tilt_x), math.sin(tilt_x)
        for i in range(segs):
            ang = 2.0 * math.pi * i / segs
            lx = math.cos(ang) * rx
            ly = math.sin(ang) * ry
            # 默认环绕 Z 轴截面；tilt_x 可倾斜截面
            py = ly * ct
            pz = ly * st
            pts.append(bm.verts.new((cx + lx, cy + py, cz + pz)))
        ring_verts.append(pts)
    for k in range(len(ring_verts) - 1):
        rA, rB = ring_verts[k], ring_verts[k + 1]
        for i in range(segs):
            j = (i + 1) % segs
            bm.faces.new([rA[i], rA[j], rB[j], rB[i]])
    if cap:
        bm.faces.new(list(reversed(ring_verts[0])))
        bm.faces.new(ring_verts[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return link_mesh_obj(name, bm, mat, smooth=smooth)


def add_hull_loft_y(name, sections, mat, z_lo=0.0, z_hi=1.0):
    """沿 Blender Y 轴（-Y 舰首，+Y 舰尾）放样写实船体段，sections: [y, z_keel, z_deck, half_beam, flare]"""
    bm = bmesh.new()
    rings = []
    for y, zk, zd, hb, flare in sections:
        y0 = zk + (zd - zk) * z_lo
        y1 = zk + (zd - zk) * z_hi
        if y1 <= y0 + 1e-4:
            continue
        f0 = 0.72 + (flare - 0.72) * max(0.0, z_lo)
        f1 = 0.72 + (flare - 0.72) * min(1.0, z_hi)
        if z_lo <= 0.01:
            pts = [
                (-hb * 0.25, y, y0),
                (-hb * f0, y, y0 + (y1 - y0) * 0.45),
                (-hb * f1, y, y1),
                (hb * f1, y, y1),
                (hb * f0, y, y0 + (y1 - y0) * 0.45),
                (hb * 0.25, y, y0),
            ]
        else:
            pts = [
                (-hb * f0, y, y0),
                (-hb * f1, y, y1),
                (hb * f1, y, y1),
                (hb * f0, y, y0),
            ]
        rings.append([bm.verts.new(p) for p in pts])
    m = len(rings[0])
    for i in range(len(rings) - 1):
        a, b = rings[i], rings[i + 1]
        for j in range(m):
            jn = (j + 1) % m
            bm.faces.new([a[j], a[jn], b[jn], b[j]])
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return link_mesh_obj(name, bm, mat, smooth=False)


def add_wheel_x(prefix, x, y, z, radius, width, mats, hub_mat=None, segs=16):
    hm = hub_mat or mats["olive_lt"]
    hw = width * 0.5
    add_cyl(prefix + "_胎", (x - hw, y, z), (x + hw, y, z), radius, radius, mats["track"], segs=segs)
    add_cyl(prefix + "_轮毂", (x - hw * 1.12, y, z), (x + hw * 1.12, y, z), radius * 0.64, radius * 0.64, hm, segs=12)
    add_cyl(prefix + "_轴盖", (x - hw * 1.24, y, z), (x + hw * 1.24, y, z), radius * 0.24, radius * 0.24, mats["gunmetal"], segs=10)


def add_track_run(prefix, sx, y_front, y_rear, z_axle, r_wheel, count, mats, width=0.24, has_return_rollers=True, skirt=True):
    # 写实履带外围多边环（围绕主动轮/诱导轮形成真实切角）+ 顶链下垂 + 履带板齿纹
    x = sx
    yz = [
        (y_front - 0.14, z_axle + 0.08),
        (y_front, z_axle + r_wheel * 0.92),
        (0.0, z_axle + r_wheel * 0.94),
        (y_rear, z_axle + r_wheel * 0.90),
        (y_rear + 0.13, z_axle + 0.08),
        (y_rear + 0.02, 0.005),
        (y_front - 0.02, 0.005),
    ]
    add_prism_yz(prefix + "_履带", x, width, yz, mats["track"])
    # 履带顶部与前后斜段凸起履带齿
    steps = max(7, int((y_rear - y_front) / 0.22))
    for k in range(steps + 1):
        ty = y_front + (y_rear - y_front) * (k / steps)
        add_box(f"{prefix}_齿_{k}", (x, ty, z_axle + r_wheel * 0.96), (width * 1.03, 0.045, 0.024), mats["armor_dk"])
    # 主动轮与诱导轮
    add_wheel_x(prefix + "_主动轮", x, y_front - 0.04, z_axle + 0.07, r_wheel * 0.78, width * 1.02, mats, mats["gunmetal"], 14)
    add_wheel_x(prefix + "_诱导轮", x, y_rear + 0.03, z_axle + 0.06, r_wheel * 0.75, width * 1.02, mats, mats["armor_dk"], 14)
    # 负重轮阵列
    for i in range(count):
        wy = y_front * 0.74 + (y_rear * 0.74 - y_front * 0.74) * (i / max(1, count - 1))
        add_wheel_x(f"{prefix}_负重轮{i}", x + (0.015 if sx > 0 else -0.015), wy, r_wheel, r_wheel, width * 0.95, mats, mats["olive_lt"], 16)
    if has_return_rollers:
        for j in (-0.42, 0.0, 0.42):
            add_cyl(f"{prefix}_托带轮{j}", (x - width * 0.46, j, z_axle + r_wheel * 0.68), (x + width * 0.46, j, z_axle + r_wheel * 0.68), 0.055, 0.055, mats["armor_dk"], 10)
    if skirt:
        # 侧裙翼子板（微向内倾覆）
        s_len = (y_rear - y_front) + 0.34
        add_box(prefix + "_侧裙", (x, (y_front + y_rear) * 0.5, z_axle + r_wheel * 1.04), (width * 1.18, s_len, 0.045), mats["olive"])
        add_box(prefix + "_前泥板", (x, y_front - 0.16, z_axle + r_wheel * 0.85), (width * 1.16, 0.16, 0.04), mats["olive_lt"], (0.35, 0, 0))


def add_tank_fittings(mats, y_front, y_rear, z_hull_top, w_hull):
    # 前大灯、牵引钩、航向机枪、驾驶员窗、散热百叶、工具箱与尾排气管
    add_cyl("前灯左", (-w_hull * 0.36, y_front + 0.08, z_hull_top - 0.04), (-w_hull * 0.36, y_front - 0.02, z_hull_top - 0.04), 0.046, 0.046, mats["steel"], 10)
    add_cyl("前灯右", (w_hull * 0.36, y_front + 0.08, z_hull_top - 0.04), (w_hull * 0.36, y_front - 0.02, z_hull_top - 0.04), 0.046, 0.046, mats["steel"], 10)
    add_box("驾驶观察缝", (-0.18, y_front + 0.10, z_hull_top - 0.02), (0.22, 0.05, 0.055), mats["gunmetal"], (-0.42, 0, 0))
    add_box("航向机枪座", (0.20, y_front + 0.06, z_hull_top - 0.05), (0.11, 0.10, 0.10), mats["armor_dk"])
    add_cyl("航向机枪", (0.20, y_front + 0.02, z_hull_top - 0.05), (0.20, y_front - 0.24, z_hull_top - 0.05), 0.018, 0.015, mats["gunmetal"], 8)
    for sx in (-0.28, 0.28):
        add_box(f"牵引钩{sx}", (sx, y_front - 0.06, 0.28), (0.045, 0.09, 0.055), mats["gunmetal"])
        add_box(f"侧工具箱{sx}", (sx * 1.45, y_rear * 0.56, z_hull_top + 0.04), (0.20, 0.34, 0.13), mats["olive_lt"])
    add_box("备用履带板", (0.0, y_front - 0.02, 0.32), (0.50, 0.045, 0.11), mats["track"], (0.35, 0, 0))
    for i, gy in enumerate((y_rear * 0.35, y_rear * 0.54, y_rear * 0.73)):
        add_box(f"散热百叶{i}", (0.0, gy, z_hull_top + 0.02), (0.56, 0.10, 0.025), mats["armor_dk"])


def build_tank(mats):
    # 主力中型坦克（T-34-85 经典倾斜装甲 + 铸造圆润炮塔）
    add_prism_yz("斜甲车体", 0.0, 0.96, [
        (-1.12, 0.28), (-0.82, 0.72), (0.68, 0.74), (1.02, 0.62), (0.94, 0.26), (-0.86, 0.20)
    ], mats["olive"])
    for sx in (-0.64, 0.64):
        add_track_run(f"履带{sx}", sx, -1.04, 1.00, 0.34, 0.20, 5, mats, width=0.24)
    add_tank_fittings(mats, -1.02, 0.96, 0.73, 0.96)
    for sx in (-0.52, 0.52):
        add_cyl(f"外挂油桶{sx}", (sx, 0.38, 0.72), (sx, 0.84, 0.72), 0.088, 0.088, mats["armor_dk"], 12)
    # 铸造斜壁炮塔
    add_loft("炮塔主甲", [
        (0.0, -0.08, 0.74, 0.44, 0.52, 0.0),
        (0.0, -0.09, 0.96, 0.40, 0.48, 0.0),
        (0.0, -0.10, 1.12, 0.32, 0.39, 0.0),
    ], mats["olive_lt"], segs=18, smooth=True)
    add_box("炮塔尾舱", (0.0, 0.38, 0.94), (0.44, 0.28, 0.24), mats["olive"])
    add_box("主炮防盾", (0.0, -0.54, 0.93), (0.34, 0.15, 0.20), mats["armor_dk"], bevel=0.025)
    add_cyl("主炮后根", (0.0, -0.58, 0.93), (0.0, -1.16, 0.94), 0.068, 0.056, mats["gunmetal"], 14)
    add_cyl("主炮前管", (0.0, -1.16, 0.94), (0.0, -1.84, 0.95), 0.048, 0.042, mats["gunmetal"], 14)
    add_cyl("炮口制退环", (0.0, -1.82, 0.95), (0.0, -1.90, 0.95), 0.056, 0.054, mats["armor_dk"], 12)
    add_cyl("同轴机枪", (0.11, -0.56, 0.93), (0.11, -0.78, 0.93), 0.015, 0.013, mats["gunmetal"], 8)
    add_cyl("车长指挥塔", (-0.14, -0.02, 1.12), (-0.14, -0.02, 1.24), 0.135, 0.125, mats["armor_dk"], 12)
    add_cyl("无线电天线", (-0.28, 0.36, 1.06), (-0.31, 0.42, 1.66), 0.008, 0.004, mats["gunmetal"], 6)
    add_cyl("车顶机枪架", (0.20, 0.08, 1.12), (0.20, 0.08, 1.32), 0.020, 0.018, mats["gunmetal"], 8)
    add_box("车顶机枪匣", (0.20, -0.02, 1.33), (0.09, 0.24, 0.08), mats["gunmetal"])
    add_cyl("车顶机枪管", (0.20, -0.14, 1.33), (0.20, -0.56, 1.33), 0.018, 0.014, mats["gunmetal"], 8)


def build_light_tank(mats):
    # 轻型快速坦克（斯图亚特/九五轻战风格：紧凑阶梯楔首、4对负重轮、轻型多边炮塔）
    add_prism_yz("轻坦车体", 0.0, 0.78, [
        (-0.92, 0.24), (-0.70, 0.62), (0.58, 0.64), (0.88, 0.50), (0.82, 0.22), (-0.72, 0.18)
    ], mats["olive"])
    for sx in (-0.52, 0.52):
        add_track_run(f"轻坦履带{sx}", sx, -0.84, 0.82, 0.30, 0.17, 4, mats, width=0.19)
    add_tank_fittings(mats, -0.84, 0.80, 0.62, 0.78)
    add_loft("轻坦炮塔", [
        (0.0, -0.06, 0.63, 0.32, 0.36, 0.0),
        (0.0, -0.07, 0.86, 0.26, 0.31, 0.0),
    ], mats["olive_lt"], segs=8, smooth=False)
    add_box("轻坦炮盾", (0.0, -0.39, 0.75), (0.22, 0.11, 0.14), mats["armor_dk"], bevel=0.015)
    add_cyl("37炮管", (0.0, -0.42, 0.75), (0.0, -1.24, 0.75), 0.036, 0.027, mats["gunmetal"], 12)
    add_cyl("轻坦车长盖", (-0.08, 0.0, 0.86), (-0.08, 0.0, 0.94), 0.10, 0.095, mats["armor_dk"], 10)
    add_cyl("轻坦天线", (0.20, 0.20, 0.85), (0.22, 0.24, 1.42), 0.007, 0.004, mats["gunmetal"], 6)


def build_heavy_tank(mats):
    # 重型突破坦克（宽大重甲+6对负重轮+加长122mm重炮+双室制退器）
    add_prism_yz("重坦车体", 0.0, 1.12, [
        (-1.26, 0.32), (-0.90, 0.82), (0.82, 0.84), (1.18, 0.68), (1.06, 0.28), (-0.96, 0.22)
    ], mats["armor_dk"])
    for sx in (-0.74, 0.74):
        add_track_run(f"重坦履带{sx}", sx, -1.16, 1.14, 0.38, 0.21, 6, mats, width=0.28)
    add_tank_fittings(mats, -1.14, 1.10, 0.82, 1.12)
    for sx in (-0.54, 0.54):
        add_cyl(f"重坦尾油箱{sx}", (sx, 0.56, 0.80), (sx, 1.02, 0.80), 0.095, 0.095, mats["olive"], 12)
    add_loft("重坦炮塔", [
        (0.0, -0.08, 0.84, 0.50, 0.60, 0.0),
        (0.0, -0.10, 1.10, 0.43, 0.52, 0.0),
        (0.0, -0.12, 1.26, 0.34, 0.42, 0.0),
    ], mats["olive"], segs=18, smooth=True)
    add_box("重坦尾舱", (0.0, 0.50, 1.04), (0.50, 0.34, 0.26), mats["armor_dk"])
    add_box("重坦厚盾", (0.0, -0.62, 1.04), (0.46, 0.18, 0.24), mats["armor_dk"], bevel=0.03)
    add_cyl("重炮管", (0.0, -0.68, 1.04), (0.0, -2.18, 1.06), 0.072, 0.052, mats["gunmetal"], 14)
    add_box("双室制退器", (0.0, -2.20, 1.06), (0.14, 0.16, 0.10), mats["steel"], bevel=0.015)
    for sx in (-0.42, 0.42):
        add_cyl(f"烟雾弹A{sx}", (sx, -0.34, 1.04), (sx * 1.24, -0.46, 1.15), 0.028, 0.025, mats["gunmetal"], 8)
        add_cyl(f"烟雾弹B{sx}", (sx, -0.22, 1.02), (sx * 1.24, -0.34, 1.13), 0.028, 0.025, mats["gunmetal"], 8)
    add_cyl("重坦指挥塔", (-0.16, 0.0, 1.26), (-0.16, 0.0, 1.40), 0.145, 0.135, mats["armor_dk"], 12)
    add_cyl("高射重机枪", (0.20, 0.08, 1.26), (0.20, -0.58, 1.48), 0.022, 0.016, mats["gunmetal"], 8)


def build_amphibious_tank(mats):
    # 水陆两栖坦克（船形滑水防浪浮箱 + 前折防浪板 + 尾部喷水导管 + 低矮炮塔）
    add_prism_yz("船形车体", 0.0, 1.02, [
        (-1.42, 0.48), (-1.18, 0.68), (1.06, 0.70), (1.32, 0.56), (1.22, 0.24), (-1.10, 0.20)
    ], mats["olive"])
    for sx in (-0.64, 0.64):
        add_box(f"浮箱翼板{sx}", (sx, 0.0, 0.48), (0.28, 2.28, 0.16), mats["olive_lt"], bevel=0.02)
        add_track_run(f"两栖履带{sx}", sx, -0.96, 0.96, 0.26, 0.15, 5, mats, width=0.18, has_return_rollers=False, skirt=False)
    add_box("前防浪挡水板", (0.0, -1.28, 0.66), (0.98, 0.04, 0.20), mats["armor_dk"], (0.38, 0, 0))
    for sx in (-0.28, 0.28):
        add_cyl(f"尾部推进涵道{sx}", (sx, 1.18, 0.28), (sx, 1.36, 0.28), 0.10, 0.09, mats["gunmetal"], 12)
    add_loft("两栖炮塔", [
        (0.0, -0.06, 0.70, 0.34, 0.40, 0.0),
        (0.0, -0.07, 0.93, 0.26, 0.31, 0.0),
    ], mats["olive_lt"], segs=12, smooth=True)
    add_cyl("两栖76炮", (0.0, -0.44, 0.82), (0.0, -1.46, 0.82), 0.042, 0.032, mats["gunmetal"], 12)
    add_cyl("涉水通气管", (-0.24, 0.82, 0.70), (-0.24, 0.82, 1.12), 0.042, 0.048, mats["armor_dk"], 10)


def build_armored_scout(mats):
    # 六轮全驱轮式装甲侦察车（V形棱角避弹车体 + 3轴6大越野轮 + 侦察炮塔）
    add_prism_yz("棱角车体", 0.0, 0.84, [
        (-1.18, 0.42), (-0.72, 0.84), (0.58, 0.84), (1.06, 0.66), (0.98, 0.34), (-0.86, 0.30)
    ], mats["olive"])
    for wy in (-0.76, 0.12, 0.78):
        add_cyl(f"车桥{wy}", (-0.54, wy, 0.32), (0.54, wy, 0.32), 0.055, 0.055, mats["armor_dk"], 10)
        for sx in (-0.54, 0.54):
            add_wheel_x(f"越野轮_{sx}_{wy}", sx, wy, 0.32, 0.30, 0.20, mats, mats["olive_lt"], 16)
            add_box(f"轮眉{sx}_{wy}", (sx, wy, 0.66), (0.23, 0.56, 0.05), mats["armor_dk"])
    add_tank_fittings(mats, -1.04, 0.96, 0.82, 0.84)
    add_loft("侦察炮塔", [
        (0.0, -0.10, 0.84, 0.30, 0.34, 0.0),
        (0.0, -0.11, 1.08, 0.22, 0.26, 0.0),
    ], mats["olive_lt"], segs=7, smooth=False)
    add_cyl("20mm机关炮", (0.0, -0.38, 0.96), (0.0, -1.16, 0.98), 0.026, 0.018, mats["gunmetal"], 10)
    add_cyl("后备胎", (0.0, 1.09, 0.52), (0.0, 1.18, 0.52), 0.24, 0.24, mats["track"], 14)
    add_cyl("鞭状天线", (0.24, 0.18, 1.06), (0.28, 0.22, 1.66), 0.007, 0.004, mats["gunmetal"], 6)


def build_artillery(mats):
    # 写实牵引野战榴弹炮（双轮辐条大炮轮 + 折角铆接防盾 + 开脚大架驻锄 + 双筒复进机 + 多孔炮口制退器 + 炮弹箱）
    add_cyl("大炮车轴", (-0.54, 0.0, 0.38), (0.54, 0.0, 0.38), 0.052, 0.052, mats["armor_dk"], 12)
    for sx in (-0.54, 0.54):
        add_wheel_x(f"炮轮{sx}", sx, 0.0, 0.38, 0.38, 0.14, mats, mats["olive_lt"], 18)
        # 金属辐条装饰
        for a in (0.0, 1.05, 2.1):
            dy, dz = math.cos(a) * 0.22, math.sin(a) * 0.22
            add_cyl(f"辐条{sx}_{a:.1f}", (sx - 0.075, -dy, 0.38 - dz), (sx - 0.075, dy, 0.38 + dz), 0.016, 0.016, mats["armor_dk"], 6)
        # 展开双大架腿 + 驻锄抓地爪
        add_box(f"大架{sx}", (sx * 0.62, 0.68, 0.22), (0.10, 1.32, 0.11), mats["olive"], (-0.23, 0, -sx * 0.34))
        add_box(f"驻锄{sx}", (sx * 0.92, 1.24, 0.09), (0.16, 0.18, 0.16), mats["armor_dk"], (0.3, 0, -sx * 0.34))
    # 上架与折角防盾
    add_box("摇架体", (0.0, 0.02, 0.50), (0.36, 0.52, 0.24), mats["olive_lt"])
    add_box("主防盾", (0.0, -0.22, 0.80), (0.94, 0.055, 0.66), mats["olive"], (-0.22, 0, 0))
    add_box("顶防盾", (0.0, -0.12, 1.13), (0.92, 0.20, 0.045), mats["olive_lt"], (0.38, 0, 0))
    for sx in (-0.34, 0.34):
        add_box(f"护耳翼{sx}", (sx * 1.44, -0.14, 0.78), (0.05, 0.22, 0.54), mats["olive"], (-0.18, 0, sx * 0.25))
    # 粗壮榴弹炮身管 + 液压复进机 + 驻退机 + 炮闩 + 多孔制退器
    add_cyl("炮尾后膛", (0.0, 0.32, 0.58), (0.0, -0.24, 0.76), 0.11, 0.10, mats["gunmetal"], 14)
    add_cyl("主炮管", (0.0, -0.24, 0.76), (0.0, -1.46, 1.15), 0.072, 0.058, mats["gunmetal"], 14)
    add_box("炮口制退器", (0.0, -1.48, 1.16), (0.14, 0.18, 0.11), mats["steel"], (-0.31, 0, 0))
    add_cyl("复进筒下", (0.0, 0.16, 0.50), (0.0, -0.78, 0.80), 0.048, 0.046, mats["steel"], 10)
    add_cyl("驻退筒上", (0.0, 0.14, 0.73), (0.0, -0.68, 1.00), 0.036, 0.034, mats["armor_dk"], 10)
    add_cyl("瞄准手轮", (-0.32, 0.08, 0.62), (-0.42, 0.08, 0.62), 0.095, 0.095, mats["gunmetal"], 12)
    # 旁置弹药箱与整装铜弹
    add_box("木炮弹箱", (0.68, 0.65, 0.18), (0.44, 0.32, 0.32), mats["wood"])
    for rx in (0.56, 0.68, 0.80):
        add_cyl(f"黄铜炮弹{rx}", (rx, 0.65, 0.34), (rx, 0.65, 0.58), 0.032, 0.022, mats["brass"], 10)


def add_truck_chassis(mats, bed_open=True):
    # 写实军卡 6x6 底盘、梯形长鼻引擎盖、竖格栅、防弹分片挡风、翼子板大灯与三轴六轮
    add_box("卡车大梁", (0.0, 0.12, 0.42), (0.76, 2.38, 0.14), mats["armor_dk"])
    add_box("前保险杠", (0.0, -1.14, 0.40), (1.12, 0.12, 0.14), mats["gunmetal"])
    add_box("长鼻引擎盖", (0.0, -0.82, 0.68), (0.72, 0.68, 0.38), mats["olive"], bevel=0.04)
    add_box("水箱竖格栅", (0.0, -1.17, 0.68), (0.64, 0.04, 0.32), mats["gunmetal"])
    add_box("驾驶室", (0.0, -0.22, 0.86), (1.02, 0.58, 0.66), mats["olive_lt"], bevel=0.04)
    add_box("前挡风玻璃", (0.0, -0.52, 0.96), (0.86, 0.04, 0.24), mats["glass"], (-0.12, 0, 0))
    add_box("玻璃中隔条", (0.0, -0.53, 0.96), (0.04, 0.05, 0.26), mats["armor_dk"], (-0.12, 0, 0))
    for sx in (-0.44, 0.44):
        add_box(f"前翼子板{sx}", (sx, -0.80, 0.54), (0.28, 0.64, 0.08), mats["olive"])
        add_cyl(f"卡车灯{sx}", (sx * 0.92, -0.96, 0.62), (sx * 0.92, -1.08, 0.62), 0.048, 0.048, mats["steel"], 10)
    for wy in (-0.82, 0.34, 0.96):
        add_cyl(f"卡车轴{wy}", (-0.54, wy, 0.28), (0.54, wy, 0.28), 0.05, 0.05, mats["armor_dk"], 10)
        for sx in (-0.54, 0.54):
            add_wheel_x(f"卡车轮_{sx}_{wy}", sx, wy, 0.28, 0.27, 0.19 if wy < 0 else 0.24, mats, mats["olive"], 14)
    if bed_open:
        add_box("货箱底板", (0.0, 0.68, 0.54), (1.08, 1.24, 0.08), mats["wood"])


def add_arch_along_y(name, y1, y2, z_base, half_w, height, mat, segs=10):
    """沿 Y 轴拉出弧形半圆柱顶篷（带厚度近似），用于卡车帆布篷或圆拱仓顶。"""
    bm = bmesh.new()
    rings = []
    for y in (y1, (y1 + y2) * 0.5, y2):
        ring = []
        for i in range(segs + 1):
            a = math.pi * i / segs
            x = math.cos(a) * half_w
            z = z_base + math.sin(a) * height
            ring.append(bm.verts.new((x, y, z)))
        # 闭合底边形成实心半椭圆截面
        rings.append(ring)
    n = segs + 1
    for k in range(len(rings) - 1):
        ra, rb = rings[k], rings[k + 1]
        for i in range(n - 1):
            bm.faces.new([ra[i], ra[i + 1], rb[i + 1], rb[i]])
        bm.faces.new([ra[-1], ra[0], rb[0], rb[-1]])
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return link_mesh_obj(name, bm, mat, smooth=True)


def add_loft_y(name, sections, mat, segs=16, cap=True, smooth=True):
    """沿 Y 轴放样截面，sections: [(y, cz, rx, rz)]。"""
    bm = bmesh.new()
    rings = []
    for y, cz, rx, rz in sections:
        ring = []
        for i in range(segs):
            a = 2.0 * math.pi * i / segs
            ring.append(bm.verts.new((math.cos(a) * rx, y, cz + math.sin(a) * rz)))
        rings.append(ring)
    for k in range(len(rings) - 1):
        ra, rb = rings[k], rings[k + 1]
        for i in range(segs):
            j = (i + 1) % segs
            bm.faces.new([ra[i], ra[j], rb[j], rb[i]])
    if cap:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return link_mesh_obj(name, bm, mat, smooth=smooth)


def build_motorized(mats):
    add_truck_chassis(mats, bed_open=True)
    # 货箱木栏板 + 写实弧形帆布军篷（沿 Y 轴放样半圆拱 + 骨架肋条）
    add_box("左栏板", (-0.52, 0.68, 0.74), (0.06, 1.22, 0.34), mats["wood"])
    add_box("右栏板", (0.52, 0.68, 0.74), (0.06, 1.22, 0.34), mats["wood"])
    add_box("尾栏板", (0.0, 1.28, 0.72), (1.08, 0.06, 0.32), mats["wood"])
    add_box("蓬墙左", (-0.50, 0.68, 1.00), (0.04, 1.18, 0.24), mats["canvas"])
    add_box("蓬墙右", (0.50, 0.68, 1.00), (0.04, 1.18, 0.24), mats["canvas"])
    add_arch_along_y("帆布顶篷", 0.09, 1.27, 1.11, 0.52, 0.34, mats["canvas"], segs=12)
    for ty in (0.14, 0.48, 0.84, 1.20):
        add_arch_along_y(f"篷肋{ty}", ty - 0.025, ty + 0.025, 1.11, 0.535, 0.355, mats["olive_lt"], segs=10)


def build_rocket(mats):
    add_truck_chassis(mats, bed_open=True)
    # 喀秋莎多联滑轨俯仰发射桁架 + 16 枚红头尾翼火箭弹
    add_box("旋转基座", (0.0, 0.66, 0.64), (0.72, 0.78, 0.14), mats["armor_dk"])
    add_box("工字俯仰架", (0.0, 0.60, 0.92), (0.88, 1.26, 0.08), mats["gunmetal"], (0.36, 0, 0))
    for i in range(8):
        rx = -0.35 + i * 0.10
        # 上下双层导轨发射16枚132mm火箭弹
        for layer, dz in ((0, 0.07), (1, -0.06)):
            p_tail = (rx, 1.12, 0.74 + dz)
            p_head = (rx, -0.06, 1.19 + dz)
            add_cyl(f"弹体_{layer}_{i}", p_tail, p_head, 0.025, 0.025, mats["armor_dk"], 8)
            add_cyl(f"红弹头_{layer}_{i}", p_head, (rx, -0.17, 1.23 + dz), 0.025, 0.008, mats["red_mark"], 8)


def build_mechanized(mats):
    # 经典半履带装甲运兵车（前转向前轮 + 中后履带 + 内倾防弹多面乘员舱 + 车载带盾机枪）
    add_prism_yz("半履带车体", 0.0, 0.94, [
        (-1.24, 0.46), (-0.74, 0.84), (0.96, 0.86), (1.10, 0.36), (-0.98, 0.32)
    ], mats["olive"])
    for sx in (-0.54, 0.54):
        add_wheel_x(f"前转向轮{sx}", sx, -0.88, 0.29, 0.28, 0.18, mats, mats["olive_lt"], 14)
        add_box(f"前翼子板{sx}", (sx, -0.86, 0.62), (0.24, 0.52, 0.06), mats["olive"])
        add_track_run(f"后履带{sx}", sx, -0.22, 0.98, 0.28, 0.17, 4, mats, width=0.21, has_return_rollers=False, skirt=False)
    add_box("开放舱室腔阴影", (0.0, 0.30, 0.76), (0.74, 1.16, 0.18), mats["armor_dk"])
    add_box("左折倾甲壁", (-0.43, 0.30, 0.92), (0.08, 1.22, 0.32), mats["olive_lt"], (0, 0.22, 0))
    add_box("右折倾甲壁", (0.43, 0.30, 0.92), (0.08, 1.22, 0.32), mats["olive_lt"], (0, -0.22, 0))
    add_box("前装甲挡板", (0.0, -0.34, 0.92), (0.84, 0.08, 0.30), mats["olive_lt"], (-0.25, 0, 0))
    add_box("驾驶员防弹缝", (-0.20, -0.38, 0.95), (0.22, 0.05, 0.06), mats["glass"])
    add_box("机枪盾板", (0.0, -0.40, 1.14), (0.34, 0.05, 0.24), mats["armor_dk"], (-0.2, 0, 0))
    add_cyl("车载高平机枪", (0.0, -0.32, 1.14), (0.0, -0.86, 1.16), 0.022, 0.017, mats["gunmetal"], 8)


def build_spg_base(mats):
    add_prism_yz("自行底盘", 0.0, 0.96, [
        (-1.08, 0.28), (-0.80, 0.66), (0.90, 0.68), (0.98, 0.30), (-0.86, 0.22)
    ], mats["olive"])
    for sx in (-0.64, 0.64):
        add_track_run(f"自履带{sx}", sx, -1.00, 0.96, 0.32, 0.18, 5, mats, width=0.22)
    add_tank_fittings(mats, -0.96, 0.92, 0.66, 0.96)


def build_self_propelled_artillery(mats):
    build_spg_base(mats)
    # 敞开半高倾斜防弹战斗室（前盾+左右折甲+内部炮闩）+ 粗管152mm大榴弹炮 + 行军炮架锁
    add_box("前战斗甲", (0.0, -0.28, 0.92), (0.88, 0.08, 0.52), mats["olive_lt"], (-0.26, 0, 0))
    for sx in (-0.44, 0.44):
        add_box(f"侧战斗壁{sx}", (sx, 0.24, 0.92), (0.07, 1.02, 0.48), mats["olive_lt"])
    add_box("内底板", (0.0, 0.24, 0.70), (0.80, 0.96, 0.08), mats["armor_dk"])
    add_cyl("重榴弹炮管", (0.0, -0.22, 0.96), (0.0, -1.56, 1.38), 0.088, 0.072, mats["gunmetal"], 14)
    add_cyl("炮盾复进筒", (0.0, -0.20, 0.80), (0.0, -0.84, 1.00), 0.052, 0.048, mats["steel"], 10)
    add_cyl("行军托炮锁", (0.0, -0.78, 0.66), (0.0, -0.78, 1.06), 0.022, 0.022, mats["armor_dk"], 8)


def build_self_propelled_at(mats):
    build_spg_base(mats)
    # 全封闭大倾角楔形避弹战斗室（SU-100/追猎者）+ 猪鼻防盾 + 超长100mm反坦克炮
    add_prism_yz("楔形战斗室", 0.0, 0.94, [
        (-0.56, 0.66), (-0.22, 1.12), (0.58, 1.10), (0.72, 0.66)
    ], mats["olive_lt"])
    add_box("猪鼻主防盾", (0.0, -0.44, 0.90), (0.34, 0.24, 0.24), mats["armor_dk"], bevel=0.04)
    add_cyl("100mm超长主炮", (0.0, -0.48, 0.90), (0.0, -2.08, 0.92), 0.056, 0.042, mats["gunmetal"], 14)
    add_box("炮口制退器", (0.0, -2.10, 0.92), (0.11, 0.13, 0.08), mats["steel"], bevel=0.01)
    add_cyl("右车长塔", (-0.24, 0.16, 1.12), (-0.24, 0.16, 1.24), 0.12, 0.11, mats["armor_dk"], 12)


def build_self_propelled_aa(mats):
    build_spg_base(mats)
    # 开放式六边形旋转防空炮塔 + 四联装 37mm 仰天防空机关炮 + 环形瞄准器
    add_loft("防空环塔", [
        (0.0, 0.0, 0.66, 0.42, 0.46, 0.0),
        (0.0, 0.0, 1.04, 0.36, 0.40, 0.0),
    ], mats["olive_lt"], segs=6, cap=False, smooth=False)
    add_box("炮座底台", (0.0, 0.0, 0.78), (0.48, 0.48, 0.22), mats["armor_dk"])
    for sx in (-0.16, -0.06, 0.06, 0.16):
        add_cyl(f"高射炮管{sx}", (sx, -0.06, 0.96), (sx, -1.04, 1.72), 0.025, 0.018, mats["gunmetal"], 10)
        add_cyl(f"消焰喇叭{sx}", (sx, -1.04, 1.72), (sx, -1.12, 1.78), 0.018, 0.032, mats["steel"], 8)
    for sx in (-0.28, 0.28):
        add_box(f"高炮供弹箱{sx}", (sx, -0.02, 1.02), (0.14, 0.28, 0.22), mats["wood"])
    add_cyl("环形瞄准具", (0.24, -0.44, 1.30), (0.24, -0.46, 1.32), 0.09, 0.09, mats["steel"], 12, cap=False)


def build_armored_train(mats):
    # 写实重型装甲列车：工字双钢轨 + 枕木路基 + 前导双轴炮塔作战车厢 + 后联重甲蒸汽机车
    for sx in (-0.42, 0.42):
        add_box(f"铁轨{sx}", (sx, 0.0, 0.07), (0.065, 4.4, 0.09), mats["steel"])
    for i in range(16):
        ty = -2.0 + i * 0.266
        add_box(f"枕木{i}", (0.0, ty, 0.02), (1.16, 0.12, 0.05), mats["wood"])
    # 前导装甲炮车 (y: -1.86 .. -0.18)
    add_prism_yz("前炮车装甲壳", 0.0, 1.02, [
        (-1.88, 0.36), (-1.70, 0.92), (-0.20, 0.92), (-0.16, 0.36)
    ], mats["armor_dk"])
    add_box("前车底架", (0.0, -1.02, 0.30), (0.98, 1.62, 0.14), mats["gunmetal"])
    for wy in (-1.52, -1.18, -0.82, -0.48):
        for sx in (-0.42, 0.42):
            add_wheel_x(f"炮车轮_{sx}_{wy}", sx, wy, 0.22, 0.17, 0.07, mats, mats["gunmetal"], 12)
    add_box("前车观察缝", (0.0, -1.78, 0.72), (0.48, 0.04, 0.06), mats["glass"], (-0.30, 0, 0))
    add_loft("列车炮塔", [
        (0.0, -1.16, 0.92, 0.34, 0.38, 0.0),
        (0.0, -1.18, 1.16, 0.27, 0.31, 0.0),
    ], mats["olive_lt"], segs=12, smooth=True)
    add_cyl("列车主炮", (0.0, -1.48, 1.04), (0.0, -2.26, 1.05), 0.046, 0.036, mats["gunmetal"], 12)
    add_box("车厢连接风挡", (0.0, -0.05, 0.62), (0.64, 0.32, 0.56), mats["track"])
    # 后联装甲机车 (y: 0.10 .. 1.92)
    add_box("机车车厢", (0.0, 1.02, 0.68), (1.06, 1.80, 0.72), mats["olive"], bevel=0.04)
    add_box("机车底裙", (0.0, 1.02, 0.36), (1.08, 1.76, 0.24), mats["armor_dk"])
    for wy in (0.42, 0.78, 1.18, 1.56):
        for sx in (-0.42, 0.42):
            add_wheel_x(f"机车轮_{sx}_{wy}", sx, wy, 0.22, 0.18, 0.07, mats, mats["gunmetal"], 12)
    add_cyl("装甲锅炉罩", (0.0, 0.92, 1.02), (0.0, 1.78, 1.02), 0.32, 0.32, mats["armor_dk"], 12)
    add_cyl("机车烟囱", (0.0, 0.58, 1.16), (0.0, 0.58, 1.46), 0.12, 0.14, mats["track"], 12)
    add_box("司令观测塔", (0.0, 1.44, 1.24), (0.52, 0.48, 0.26), mats["olive_lt"])
    add_box("观测窗", (0.0, 1.20, 1.28), (0.42, 0.03, 0.07), mats["glass"])


def build_aircraft(mats):
    # 写实二战主力单发战斗攻击机（流线机身 + 沿 Y 轴放样水滴玻璃座舱 + 金属框架 + 渐缩梯形主翼 + 四叶桨 + 翼下挂弹）
    add_loft_y("流线机身", [
        (-1.26, 0.68, 0.09, 0.09),
        (-1.08, 0.68, 0.21, 0.22),
        (-0.56, 0.68, 0.24, 0.27),
        (-0.08, 0.66, 0.23, 0.25),
        (0.55, 0.66, 0.16, 0.19),
        (1.18, 0.68, 0.07, 0.12),
    ], mats["olive"], segs=16, smooth=True)

    # 水滴形透明气泡座舱（沿 Y 轴放样，真流线纵剖面）+ 座舱金属框架 + 飞行员头靠
    add_loft_y("气泡座舱", [
        (-0.38, 0.83, 0.04, 0.03),
        (-0.26, 0.88, 0.11, 0.11),
        (-0.04, 0.90, 0.13, 0.13),
        (0.24, 0.86, 0.09, 0.09),
        (0.46, 0.78, 0.03, 0.03),
    ], mats["glass"], segs=12, smooth=True)
    for fy in (-0.20, -0.02, 0.16):
        add_box(f"座舱框_{fy}", (0.0, fy, 0.98), (0.21, 0.024, 0.06), mats["armor_dk"])
    add_box("飞行员靠背", (0.0, 0.08, 0.88), (0.09, 0.05, 0.16), mats["armor_dk"])
    add_cyl("引擎散热环", (0.0, -1.24, 0.68), (0.0, -1.16, 0.68), 0.17, 0.20, mats["gunmetal"], 14)
    # 梯形渐缩带微上反角左右主翼
    for sx in (-1.0, 1.0):
        for s in range(1, 6):
            x = sx * (0.20 + s * 0.24)
            chord = 0.64 - s * 0.072
            y_c = -0.22 + s * 0.032
            z_w = 0.56 + s * 0.022
            add_box(f"主翼段_{sx}_{s}", (x, y_c, z_w), (0.26, chord, 0.054 - s * 0.005), mats["olive_lt"], (0, sx * 0.09, 0))
        add_box(f"水平尾翼_{sx}", (sx * 0.36, 1.04, 0.72), (0.48, 0.24, 0.032), mats["olive_lt"])
        add_cyl(f"翼标_{sx}", (sx * 0.84, -0.15, 0.62), (sx * 0.84, -0.15, 0.64), 0.14, 0.14, mats["red_mark"], 14)
        add_cyl(f"起落架_{sx}", (sx * 0.44, -0.28, 0.54), (sx * 0.46, -0.32, 0.18), 0.024, 0.022, mats["gunmetal"], 8)
        add_wheel_x(f"起落轮_{sx}", sx * 0.46, -0.32, 0.15, 0.14, 0.075, mats, mats["armor_dk"], 12)
        add_cyl(f"翼下航弹_{sx}", (sx * 0.68, -0.02, 0.44), (sx * 0.68, -0.44, 0.44), 0.048, 0.028, mats["armor_dk"], 10)
        add_cyl(f"翼炮管_{sx}", (sx * 0.56, -0.48, 0.58), (sx * 0.56, -0.68, 0.58), 0.015, 0.013, mats["gunmetal"], 6)
    add_box("垂尾", (0.0, 1.06, 0.94), (0.048, 0.34, 0.42), mats["olive_lt"])
    add_cyl("尾轮", (0.0, 1.06, 0.54), (0.0, 1.06, 0.43), 0.020, 0.020, mats["track"], 8)
    add_cyl("桨毂罩", (0.0, -1.24, 0.68), (0.0, -1.39, 0.68), 0.12, 0.02, mats["steel"], 12)
    for k in range(4):
        ang = k * math.pi * 0.5 + 0.35
        dx, dz = math.cos(ang) * 0.29, math.sin(ang) * 0.29
        add_box(f"桨叶_{k}", (dx, -1.30, 0.68 + dz), (0.08, 0.025, 0.54), mats["track"], (0, ang, 0))


def build_warship(mats):
    # 写实长首楼驱逐舰/轻巡洋舰（放样剪型舰首 + 三层色带 + 甲板+ A/B/X三座双联炮塔 + 罗经舰桥 + 双烟囱 + 鱼雷管与三脚桅 + 锚）
    sections = [
        (-1.82, 0.12, 0.62, 0.015, 1.48),  # 锋利飞剪首
        (-1.46, 0.04, 0.57, 0.14, 1.38),
        (-0.95, 0.02, 0.53, 0.26, 1.26),
        (-0.42, 0.01, 0.50, 0.33, 1.18),   # 长首楼折角
        (-0.32, 0.01, 0.43, 0.34, 1.14),
        (0.24, 0.01, 0.41, 0.35, 1.10),
        (0.84, 0.01, 0.40, 0.32, 1.08),
        (1.36, 0.02, 0.39, 0.26, 1.06),
        (1.68, 0.06, 0.38, 0.18, 1.04),
    ]
    add_hull_loft_y("船底红壳", sections, mats["hull_red"], 0.00, 0.24)
    add_hull_loft_y("水线黑带", sections, mats["track"], 0.23, 0.34)
    add_hull_loft_y("干舷海灰", sections, mats["naval_grey"], 0.33, 1.00)
    add_box("后甲板木面", (0.0, 0.65, 0.42), (0.54, 1.88, 0.025), mats["wood"])
    add_cyl("起锚绞盘", (0.0, -1.38, 0.56), (0.0, -1.38, 0.62), 0.045, 0.040, mats["gunmetal"], 10)
    add_box("舰桥前层", (0.0, -0.24, 0.58), (0.42, 0.72, 0.20), mats["naval_grey"])
    add_box("罗经舰桥", (0.0, -0.34, 0.76), (0.34, 0.40, 0.18), mats["naval_lt"])
    add_box("舰桥翼台", (0.0, -0.40, 0.78), (0.58, 0.16, 0.07), mats["naval_lt"])
    add_box("驾驶观测窗", (0.0, -0.545, 0.79), (0.28, 0.025, 0.05), mats["glass"])
    add_cyl("射控测距塔", (0.0, -0.36, 0.85), (0.0, -0.36, 0.98), 0.08, 0.07, mats["naval_grey"], 12)
    add_cyl("测距基线杆", (-0.15, -0.36, 0.95), (0.15, -0.36, 0.95), 0.022, 0.022, mats["gunmetal"], 8)
    # 三脚主桅与雷达天线
    add_cyl("前主桅", (0.0, -0.22, 0.84), (0.0, -0.16, 1.56), 0.022, 0.011, mats["gunmetal"], 8)
    for sx in (-0.14, 0.14):
        add_cyl(f"桅斜撑{sx}", (sx, -0.12, 0.68), (0.0, -0.18, 1.32), 0.014, 0.010, mats["gunmetal"], 6)
    add_box("雷达格栅", (0.0, -0.16, 1.58), (0.26, 0.03, 0.10), mats["steel"])
    add_cyl("后信号桅", (0.0, 0.72, 0.46), (0.0, 0.80, 1.24), 0.018, 0.009, mats["gunmetal"], 8)
    # 双后倾烟囱与黑帽
    for fz, r in ((0.0, 1.0), (0.40, 0.90)):
        add_cyl(f"烟囱_{fz}", (0.0, fz, 0.56), (0.0, fz + 0.09, 1.06), 0.10 * r, 0.09 * r, mats["naval_grey"], 14)
        add_cyl(f"烟囱帽_{fz}", (0.0, fz + 0.08, 1.02), (0.0, fz + 0.10, 1.10), 0.095 * r, 0.09 * r, mats["track"], 14)
    # 舯部鱼雷管、两舷救生艇与防空炮台
    for tx in (-0.045, -0.015, 0.015, 0.045):
        add_cyl(f"鱼雷管{tx}", (tx, 0.42, 0.54), (tx, 0.72, 0.54), 0.016, 0.016, mats["gunmetal"], 8)
    for sx in (-0.27, 0.27):
        add_box(f"救生艇{sx}", (sx, 0.18, 0.58), (0.09, 0.34, 0.08), mats["naval_lt"], bevel=0.02)
        add_cyl(f"高炮台{sx}", (sx * 0.9, 0.55, 0.43), (sx * 0.9, 0.55, 0.52), 0.065, 0.068, mats["naval_lt"], 10)
        add_cyl(f"高炮管{sx}", (sx * 0.9, 0.55, 0.52), (sx * 1.3, 0.48, 0.62), 0.012, 0.010, mats["gunmetal"], 6)
    # A/B/X 三座双联主炮塔
    add_cyl("B高炮座", (0.0, -0.74, 0.50), (0.0, -0.74, 0.64), 0.145, 0.135, mats["naval_grey"], 12)
    for ty, tz, sgn in ((-1.12, 0.52, -1), (-0.74, 0.64, -1), (1.14, 0.40, 1)):
        add_box(f"炮塔室_{ty}", (0.0, ty, tz + 0.07), (0.24, 0.28, 0.13), mats["naval_lt"], bevel=0.02)
        for bx in (-0.048, 0.048):
            add_cyl(f"主炮管_{ty}_{bx}", (bx, ty + sgn * 0.14, tz + 0.07), (bx, ty + sgn * 0.54, tz + 0.10), 0.020, 0.015, mats["gunmetal"], 8)


MODELS = [
    ("tank", build_tank),
    ("light_tank", build_light_tank),
    ("heavy_tank", build_heavy_tank),
    ("amphibious_tank", build_amphibious_tank),
    ("armored_scout", build_armored_scout),
    ("artillery", build_artillery),
    ("rocket", build_rocket),
    ("self_propelled_artillery", build_self_propelled_artillery),
    ("self_propelled_at", build_self_propelled_at),
    ("self_propelled_aa", build_self_propelled_aa),
    ("mechanized", build_mechanized),
    ("motorized", build_motorized),
    ("armored_train", build_armored_train),
    ("aircraft", build_aircraft),
    ("warship", build_warship),
]


def main():
    for name, fn in MODELS:
        mats = reset_scene()
        fn(mats)
        meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
        assert meshes, f"{name} 未生成网格"
        bpy.ops.object.select_all(action="DESELECT")
        for o in meshes:
            o.select_set(True)
        bpy.context.view_layer.objects.active = meshes[0]
        glb_path = OUT_DIR / f"{name}.glb"
        blend_path = OUT_DIR / f"{name}.blend"
        bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))
        bpy.ops.export_scene.gltf(
            filepath=str(glb_path),
            export_format="GLB",
            use_selection=True,
            export_apply=True,
        )
        tris = sum(len(o.data.polygons) for o in meshes)
        kb = round(glb_path.stat().st_size / 1024, 1)
        print(f"BUILT {name:26s} objs={len(meshes):3d} faces~={tris:4d} glb={kb:6.1f}KB")


if __name__ == "__main__":
    main()
